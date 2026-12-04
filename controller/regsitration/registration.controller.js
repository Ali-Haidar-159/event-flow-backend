// ===== initial code =====

"use strict";

// ===== main code =====

// import all the packages 
const crypto = require("crypto");
const prismaClient = require("../../utils/prisma.utils");

const prisma = prismaClient;
if (prisma && !prisma.Registration) {
    prisma.Registration = prisma.registration;
    prisma.Event = prisma.event;
    prisma.Payment = prisma.payment;
    prisma.User = prisma.user;
    prisma.Attendance = prisma.attendance;
}

let postEventRegister = async function (req, res) {
    try {
        const eventId = req.query.eventId || req.body.eventId;
        const userId = req.user?.id || req.body.userId || req.query.userId;

        if (!eventId) {
            return res.status(400).json({
                success: false,
                message: "Event ID is required"
            });
        }

        if (!userId) {
            return res.status(400).json({
                success: false,
                message: "User ID is required"
            });
        }

        const event = await (prisma.event || prisma.Event).findUnique({
            where: { id: eventId }
        });

        if (!event) {
            return res.status(404).json({
                success: false,
                message: "Event not found"
            });
        }

        // Check if already registered
        const existingRegistration = await (prisma.registration || prisma.Registration).findUnique({
            where: {
                userId_eventId: { userId, eventId }
            },
            include: {
                payment: true
            }
        });

        if (existingRegistration) {
            const isConfirmed =
                existingRegistration.status === "CONFIRMED" ||
                existingRegistration.payment?.status === "SUCCESS" ||
                existingRegistration.payment?.status === "COMPLETED";

            if (isConfirmed) {
                return res.status(400).json({
                    success: false,
                    message: "You have already registered for this event.",
                    data: existingRegistration
                });
            }

            // Incomplete / abandoned registration (e.g. closed bKash modal before paying):
            // Clean it up so the user can re-initiate a fresh registration & payment session.
            await (prisma.registration || prisma.Registration).delete({
                where: { id: existingRegistration.id }
            });
        }

        // Handle free event or compute 10% Club Member Discount for paid events
        const originalFee = Number(event.registrationFee) || 0;
        let isClubMember = false;
        if (event.clubId && originalFee > 0) {
            const membershipDelegate = prisma.clubMembership || prisma.ClubMembership;
            if (membershipDelegate) {
                const membership = await membershipDelegate.findUnique({
                    where: { userId_clubId: { userId, clubId: event.clubId } }
                });
                isClubMember = Boolean(membership);
            }
        }
        const finalFee = isClubMember
            ? Number((originalFee * 0.9).toFixed(2))
            : originalFee;

        if (originalFee === 0) {
            const uniqueTicketId = `TICKET_${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
            const registration = await (prisma.registration || prisma.Registration).create({
                data: {
                    userId,
                    eventId,
                    status: "CONFIRMED",
                    ticketId: uniqueTicketId,
                    payment: {
                        create: {
                            amount: 0,
                            status: "SUCCESS",
                            method: "BKASH",
                            transactionId: `FREE_${Date.now()}`
                        }
                    }
                },
                include: {
                    payment: true,
                    event: true,
                    user: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                            studentId: true,
                            department: true,
                            role: true
                        }
                    }
                }
            });

            return res.status(200).json({
                success: true,
                message: "Registration confirmed successfully for free event.",
                data: {
                    registrationId: registration.id,
                    ticketId: registration.ticketId,
                    transactionId: registration.payment?.transactionId,
                    amount: 0,
                    originalFee: 0,
                    discountApplied: false,
                    discountPercent: 0,
                    registrationStatus: registration.status,
                    paymentStatus: registration.payment?.status,
                    event: registration.event,
                    user: registration.user
                }
            });
        }

        // Paid event: create registration and payment (INITIATED status) with member discount if applicable
        const registration = await (prisma.registration || prisma.Registration).create({
            data: {
                userId,
                eventId,
                status: "PENDING",
                payment: {
                    create: {
                        amount: finalFee,
                        status: "INITIATED",
                        method: "BKASH"
                    }
                }
            },
            include: {
                payment: true,
                event: true
            }
        });

        return res.status(200).json({
            success: true,
            message: isClubMember
                ? "Registration initiated with 10% club member discount applied. Please complete the payment."
                : "Registration initiated. Please complete the payment.",
            data: {
                registrationId: registration.id,
                amount: finalFee,
                originalFee,
                discountApplied: isClubMember,
                discountPercent: isClubMember ? 10 : 0,
                paymentStatus: registration.payment?.status,
                paymentId: registration.payment?.id
            }
        });

    } catch (err) {
        console.log("Find error to register an event : ", err.message);

        return res.status(400).json({
            success: false,
            message: "Find error to register an event",
            error: err.message
        });
    }
};

const verifyAndCompletePayment = async (req, res) => {
    try {
        const { paymentId, transactionId } = req.body;

        if (!paymentId) {
            return res.status(400).json({
                success: false,
                message: "Payment ID is required"
            });
        }

        const payment = await (prisma.payment || prisma.Payment).findUnique({
            where: { id: paymentId },
            include: { registration: true }
        });

        if (!payment) {
            return res.status(404).json({
                success: false,
                message: "Payment session not found"
            });
        }

        if (payment.status === "SUCCESS" || payment.status === "COMPLETED") {
            return res.status(400).json({
                success: false,
                message: "Payment already completed for this session."
            });
        }

        const uniqueTrxId = transactionId || `TRX_BKASH_${Date.now()}`;
        const uniqueTicketId = `TICKET_${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

        const updatedResult = await prisma.$transaction(async (tx) => {
            const paymentDelegate = tx.payment || tx.Payment;
            const registrationDelegate = tx.registration || tx.Registration;

            const updatedPayment = await paymentDelegate.update({
                where: { id: payment.id },
                data: {
                    status: "SUCCESS",
                    transactionId: uniqueTrxId
                }
            });

            const updatedRegistration = await registrationDelegate.update({
                where: { id: payment.registrationId },
                data: {
                    status: "CONFIRMED",
                    ticketId: uniqueTicketId
                },
                include: {
                    event: true,
                    user: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                            studentId: true,
                            department: true,
                            phone: true,
                            role: true
                        }
                    }
                }
            });

            return { updatedPayment, updatedRegistration };
        });

        return res.status(200).json({
            success: true,
            message: "Payment successful! Registration and ticket confirmed.",
            data: {
                ticketId: updatedResult.updatedRegistration.ticketId,
                transactionId: updatedResult.updatedPayment.transactionId,
                event: updatedResult.updatedRegistration.event,
                eventTitle: updatedResult.updatedRegistration.event.title,
                user: updatedResult.updatedRegistration.user,
                registrationStatus: updatedResult.updatedRegistration.status,
                paymentStatus: updatedResult.updatedPayment.status
            }
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
};

const getMyRegistrations = async (req, res) => {
    try {
        const userId = req.user?.id || req.query.userId || req.body.userId;

        if (!userId) {
            return res.status(400).json({
                success: false,
                message: "User ID is required"
            });
        }

        const registrationDelegate = prisma.registration || prisma.Registration;

        const registrations = await registrationDelegate.findMany({
            where: { userId },
            include: {
                event: {
                    include: {
                        club: true
                    }
                },
                payment: true,
                attendance: true
            },
            orderBy: {
                createdAt: "desc"
            }
        });

        const formatted = registrations.map((reg) => {
            const isAttended = Boolean(
                reg.attendance && (reg.attendance.status === "PRESENT" || reg.attendance.status === "ATTENDED")
            );
            return {
                id: reg.id,
                registrationId: reg.id,
                userId: reg.userId,
                eventId: reg.eventId,
                status: reg.status,
                ticketId: reg.ticketId,
                createdAt: reg.createdAt,
                event: reg.event,
                payment: reg.payment,
                attendance: reg.attendance,
                isAttended,
                attendedAt: reg.attendance?.scannedAt || null,
                attendanceStatus: isAttended ? (reg.attendance.status || "PRESENT") : "NOT_ATTENDED"
            };
        });

        return res.status(200).json({
            success: true,
            count: formatted.length,
            data: formatted
        });
    } catch (error) {
        console.error("Error fetching registrations: ", error.message);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch registrations",
            error: error.message
        });
    }
};

const getEventRegistrations = async (req, res) => {
    try {
        const eventId = req.query?.eventId || req.params?.eventId || req.body?.eventId;
        const actingUserId = req.user?.id || req.query?.adminUserId || req.body?.adminUserId;

        if (!eventId) {
            return res.status(400).json({
                success: false,
                message: "Event ID is required"
            });
        }

        const eventDelegate = prisma.event || prisma.Event;
        const userDelegate = prisma.user || prisma.User;
        const registrationDelegate = prisma.registration || prisma.Registration;
        const attendanceDelegate = prisma.attendance || prisma.Attendance;

        const targetEvent = await eventDelegate.findUnique({
            where: { id: String(eventId) },
            include: { club: true }
        });

        if (!targetEvent) {
            return res.status(404).json({
                success: false,
                message: "Event not found"
            });
        }

        if (actingUserId) {
            const actingUser = await userDelegate.findUnique({
                where: { id: String(actingUserId) },
                select: { id: true, email: true, role: true }
            });

            if (actingUser && actingUser.role !== "ADMIN" && actingUser.role !== "SUPER_ADMIN") {
                return res.status(403).json({
                    success: false,
                    message: "Only Club Admins or Super Admins can view event registrations."
                });
            }

            if (
                actingUser &&
                actingUser.role === "ADMIN" &&
                targetEvent.club?.admin &&
                actingUser.email &&
                targetEvent.club.admin.trim().toLowerCase() !== actingUser.email.trim().toLowerCase()
            ) {
                return res.status(403).json({
                    success: false,
                    message: "You can only view registrations for your own club's events."
                });
            }
        }

        const [registrations, attendances] = await Promise.all([
            registrationDelegate.findMany({
                where: { eventId: String(eventId) },
                include: {
                    user: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                            studentId: true,
                            department: true,
                            phone: true,
                            role: true,
                            preference: {
                                select: {
                                    graduationYear: true
                                }
                            }
                        }
                    },
                    payment: true,
                    attendance: true
                },
                orderBy: { createdAt: "desc" }
            }),
            attendanceDelegate.findMany({
                where: { eventId: String(eventId) }
            })
        ]);

        const attendanceByTicket = new Map();
        const attendanceByUser = new Map();
        for (const att of attendances) {
            if (att.ticketId) attendanceByTicket.set(att.ticketId, att);
            if (att.userId) attendanceByUser.set(att.userId, att);
        }

        const formatted = registrations.map((reg) => {
            const attRecord =
                reg.attendance ||
                attendanceByTicket.get(reg.ticketId) ||
                attendanceByUser.get(reg.userId) ||
                null;
            const isAttended = Boolean(
                attRecord && (attRecord.status === "PRESENT" || attRecord.status === "ATTENDED")
            );
            return {
                id: reg.id,
                registrationId: reg.id,
                userId: reg.userId,
                eventId: reg.eventId,
                status: reg.status,
                ticketId: reg.ticketId,
                createdAt: reg.createdAt,
                user: reg.user,
                paymentAmount: reg.payment ? Number(reg.payment.amount) : Number(targetEvent.registrationFee || 0),
                paymentStatus: reg.payment?.status || (Number(targetEvent.registrationFee || 0) === 0 ? "FREE" : "PENDING"),
                transactionId: reg.payment?.transactionId || null,
                isAttended,
                attendedAt: attRecord?.scannedAt || null,
                attendanceStatus: isAttended ? (attRecord.status || "PRESENT") : "NOT_ATTENDED"
            };
        });

        return res.status(200).json({
            success: true,
            count: formatted.length,
            data: formatted
        });
    } catch (error) {
        console.error("Error fetching event registrations:", error.message);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch event registrations",
            error: error.message
        });
    }
};

// ===== exports code ===== 

module.exports = {
    postEventRegister,
    verifyAndCompletePayment,
    getMyRegistrations,
    getEventRegistrations,
};