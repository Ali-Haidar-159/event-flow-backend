// ===== initial code =====

"use strict";

// ===== main code =====

const prismaClient = require("../../utils/prisma.utils");
const sendEmail = require("../../utils/email.utils");
const processCertificateEmail = require("../../helpers/mail/certificate.mail");
const { generateCertificatePngBuffer } = require("../../utils/certificate.utils");

const UNIVERSITY_NAME = "Northern University Bangladesh";

const prisma = prismaClient;
if (prisma && !prisma.Attendance) {
    prisma.Attendance = prisma.attendance;
    prisma.Registration = prisma.registration;
    prisma.Event = prisma.event;
    prisma.User = prisma.user;
    prisma.Payment = prisma.payment;
}

/**
 * Generates a PNG participation certificate and emails it to the attending student.
 */
async function sendParticipationCertificateEmail({ attendeeUser, eventData, ticketId, issuedAt }) {
    if (!attendeeUser?.email) {
        return { success: false, message: "Attendee email is unavailable." };
    }

    const userDelegate = prisma.user || prisma.User;
    const clubName = eventData?.club?.name || "University Club";
    const clubAdminEmail = eventData?.club?.admin?.trim();

    let adminName = "Club Moderator";
    if (clubAdminEmail) {
        try {
            const adminUser = await userDelegate.findFirst({
                where: { email: clubAdminEmail.toLowerCase() },
                select: { name: true },
            });
            adminName = adminUser?.name || clubAdminEmail.split("@")[0] || "Club Moderator";
        } catch {
            adminName = clubAdminEmail.split("@")[0] || "Club Moderator";
        }
    }

    const eventTitle = eventData?.title || "University Event";
    const venue = eventData?.venue || "Campus Venue";

    const pngBuffer = await generateCertificatePngBuffer({
        universityName: UNIVERSITY_NAME,
        studentName: attendeeUser.name || "Registered Student",
        studentId: attendeeUser.studentId || "N/A",
        department: attendeeUser.department || "General",
        eventTitle,
        clubName,
        adminName,
        venue,
        eventDate: eventData?.date || issuedAt,
        issuedAt,
        ticketId,
    });

    const emailBody = processCertificateEmail({
        universityName: UNIVERSITY_NAME,
        studentName: attendeeUser.name || "Student",
        eventTitle,
        clubName,
        venue,
        ticketId,
    });

    const safeFileTitle = eventTitle.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 40) || "Event";
    const filename = `Certificate_${safeFileTitle}_${ticketId}.png`;

    return sendEmail(
        attendeeUser.email,
        `Your Participation Certificate - ${eventTitle}`,
        emailBody,
        [
            {
                filename,
                content: pngBuffer,
                contentType: "image/png",
                cid: "certificate-image",
            },
        ]
    );
}

const markAttendance = async (req, res) => {
    try {
        let ticketId = req.body?.ticketId || req.query?.ticketId || req.params?.ticketId;
        const eventId = req.body?.eventId || req.query?.eventId || req.params?.eventId;

        if (!ticketId) {
            return res.status(400).json({
                success: false,
                message: "Ticket ID is required"
            });
        }

        // Defensive parsing: If ticketId is a URL or JSON string, extract raw ticketId
        if (typeof ticketId === "string") {
            ticketId = ticketId.trim();
            if (ticketId.includes("ticketId=")) {
                try {
                    const match = ticketId.match(/[?&]ticketId=([^&]+)/);
                    if (match) ticketId = decodeURIComponent(match[1]);
                } catch {
                    // keep raw
                }
            } else if (ticketId.startsWith("{")) {
                try {
                    const parsed = JSON.parse(ticketId);
                    if (parsed.ticketId) ticketId = parsed.ticketId;
                } catch {
                    // keep raw
                }
            }
        }

        const registrationDelegate = prisma.registration || prisma.Registration;
        const attendanceDelegate = prisma.attendance || prisma.Attendance;

        // Find registration by ticketId or registration id
        const registration = await registrationDelegate.findFirst({
            where: {
                OR: [
                    { ticketId: ticketId },
                    { id: ticketId }
                ]
            },
            include: {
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
                },
                event: {
                    include: {
                        club: true
                    }
                }
            }
        });

        if (!registration) {
            return res.status(404).json({
                success: false,
                message: "Invalid ticket ID: Registration not found"
            });
        }

        // Verify event matches if eventId is provided
        if (eventId && registration.eventId !== eventId) {
            return res.status(400).json({
                success: false,
                message: "Ticket does not belong to this event"
            });
        }

        const targetEventId = registration.eventId;
        const targetUserId = registration.userId;

        // Check if attendance already exists
        const existingAttendance = await attendanceDelegate.findFirst({
            where: {
                OR: [
                    { ticketId: registration.ticketId },
                    { eventId: targetEventId, userId: targetUserId }
                ]
            },
            include: {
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
                },
                event: true
            }
        });

        const attendeeUser = registration.user || existingAttendance?.user;
        const eventData = registration.event || existingAttendance?.event;
        const scannedDate = existingAttendance?.scannedAt || new Date();

        if (existingAttendance) {
            return res.status(200).json({
                success: true,
                message: "Already marked attended",
                alreadyMarked: true,
                certificateSent: false,
                data: {
                    ticketId: registration.ticketId,
                    registrationId: registration.id,
                    eventId: targetEventId,
                    eventTitle: eventData?.title || "University Event",
                    clubName: eventData?.club?.name || "University Club",
                    venue: eventData?.venue || "Campus Venue",
                    studentName: attendeeUser?.name || "Registered Student",
                    studentId: attendeeUser?.studentId || "N/A",
                    email: attendeeUser?.email || "",
                    department: attendeeUser?.department || "General",
                    phone: attendeeUser?.phone || "N/A",
                    status: existingAttendance.status || "PRESENT",
                    markedAt: scannedDate instanceof Date ? scannedDate.toISOString() : new Date(scannedDate).toISOString(),
                    scannedAt: scannedDate,
                    alreadyMarked: true,
                    certificateSent: false,
                    attendee: attendeeUser,
                    event: eventData,
                    attendance: existingAttendance
                }
            });
        }

        // Create new attendance record
        const attendance = await attendanceDelegate.create({
            data: {
                eventId: targetEventId,
                userId: targetUserId,
                ticketId: registration.ticketId,
                registrationId: registration.id,
                status: "PRESENT",
                scannedAt: new Date()
            }
        });

        const newScannedDate = attendance.scannedAt || new Date();

        let certificateResult = { success: false, message: "Skipped" };
        try {
            certificateResult = await sendParticipationCertificateEmail({
                attendeeUser,
                eventData,
                ticketId: registration.ticketId,
                issuedAt: newScannedDate,
            });
        } catch (certErr) {
            console.error("Failed to generate/send certificate email:", certErr.message);
            certificateResult = { success: false, error: certErr.message };
        }

        return res.status(200).json({
            success: true,
            message: "Attendance marked successfully",
            alreadyMarked: false,
            certificateSent: Boolean(certificateResult?.success),
            data: {
                ticketId: registration.ticketId,
                registrationId: registration.id,
                eventId: targetEventId,
                eventTitle: eventData?.title || "University Event",
                clubName: eventData?.club?.name || "University Club",
                venue: eventData?.venue || "Campus Venue",
                studentName: attendeeUser?.name || "Registered Student",
                studentId: attendeeUser?.studentId || "N/A",
                email: attendeeUser?.email || "",
                department: attendeeUser?.department || "General",
                phone: attendeeUser?.phone || "N/A",
                status: "PRESENT",
                markedAt: newScannedDate instanceof Date ? newScannedDate.toISOString() : new Date(newScannedDate).toISOString(),
                scannedAt: newScannedDate,
                alreadyMarked: false,
                certificateSent: Boolean(certificateResult?.success),
                attendee: attendeeUser,
                event: eventData,
                attendance
            }
        });

    } catch (error) {
        console.error("Error marking attendance:", error.message);
        return res.status(500).json({
            success: false,
            message: "Error marking attendance",
            error: error.message
        });
    }
};

const getEventAttendance = async (req, res) => {
    try {
        const eventId = req.query?.eventId || req.params?.eventId || req.body?.eventId;

        if (!eventId) {
            return res.status(400).json({
                success: false,
                message: "Event ID is required"
            });
        }

        const attendanceDelegate = prisma.attendance || prisma.Attendance;

        const attendances = await attendanceDelegate.findMany({
            where: { eventId },
            include: {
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
                },
                registration: {
                    include: {
                        payment: true
                    }
                }
            },
            orderBy: {
                scannedAt: "desc"
            }
        });

        return res.status(200).json({
            success: true,
            count: attendances.length,
            data: attendances
        });

    } catch (error) {
        console.error("Error fetching event attendance:", error.message);
        return res.status(500).json({
            success: false,
            message: "Error fetching event attendance",
            error: error.message
        });
    }
};

const verifyTicket = async (req, res) => {
    try {
        const ticketId = req.query?.ticketId || req.params?.ticketId || req.body?.ticketId;

        if (!ticketId) {
            return res.status(400).json({
                success: false,
                message: "Ticket ID is required"
            });
        }

        const registrationDelegate = prisma.registration || prisma.Registration;
        const attendanceDelegate = prisma.attendance || prisma.Attendance;

        const registration = await registrationDelegate.findUnique({
            where: { ticketId },
            include: {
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
                },
                event: true,
                payment: true,
                attendance: true
            }
        });

        if (!registration) {
            return res.status(404).json({
                success: false,
                valid: false,
                message: "Invalid ticket ID"
            });
        }

        // Also check attendance table if not linked through relation
        const attendanceRecord = registration.attendance || await attendanceDelegate.findUnique({
            where: { ticketId }
        });

        const isAttended = Boolean(attendanceRecord);

        return res.status(200).json({
            success: true,
            valid: true,
            message: "Ticket verified successfully",
            data: {
                ticketId: registration.ticketId,
                registrationId: registration.id,
                registrationStatus: registration.status,
                isAttended,
                attendance: attendanceRecord,
                attendee: registration.user,
                event: registration.event,
                payment: registration.payment
            }
        });

    } catch (error) {
        console.error("Error verifying ticket:", error.message);
        return res.status(500).json({
            success: false,
            message: "Error verifying ticket",
            error: error.message
        });
    }
};

// ===== exports code =====

module.exports = {
    markAttendance,
    getEventAttendance,
    verifyTicket
};
