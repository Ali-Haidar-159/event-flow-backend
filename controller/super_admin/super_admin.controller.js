// ===== initial code =====

"use strict"

// ===== main code =====

// import all tha packages 
let {v4 : uuidv4} = require("uuid");

let processAdminAppointmentEmail = require("../../helpers/mail/adminAppointment.mail");
let sendEmail = require("../../utils/email.utils") ;
let prismaClient = require("../../utils/prisma.utils");

// controllers 
let createClub = async function(req,res){

    try{

        let {name,description, admin} = req.body ;

        if (!name){
            return res.status(400).json({
                success : false ,
                message : "Club name is required"
            });
        };

        let profileImageURL = null;
        if (req.file && req.file.path) {
            profileImageURL = req.file.path;
        } else if (typeof req.body?.profileImage === "string" && req.body.profileImage.trim()) {
            profileImageURL = req.body.profileImage.trim();
        }

        if (admin && admin.trim()) {
            let user = await prismaClient.User.findFirst({
                where: {
                    email: admin.trim().toLowerCase()
                }
            });

            if (user) {

                let newClub = await prismaClient.Club.create({
                    data: {
                            id: uuidv4(),
                            name,
                            description: description || null,
                            profileImage: profileImageURL,
                            admin: admin ? admin.trim().toLowerCase() : ""
                        }
                    }) ;

                await prismaClient.User.update({
                    where: {
                        email: admin.trim().toLowerCase()
                    },
                    data: {
                        role: "ADMIN",
                        clubId: newClub.id
                    }
                });


                let emailBody = processAdminAppointmentEmail(user.name, name, "http://localhost:5173/");
                let isSendEmail = await sendEmail(user.email, "Admin Appointment Mail", emailBody);

                if (isSendEmail.success) {
                    return res.status(200).json({
                        success: true,
                        message: "Club created successfully and mail sent.",
                        data: newClub
                    });
                } else {
                    return res.status(200).json({
                        success: true,
                        message: "Club created successfully but mail not send.",
                        data: newClub
                    });
                }

            }
            else{
                return res.status(201).json({
                    success: false,
                    message: "Club is not created ! Email is not found in Event Flow"
                });
            }

        }

    }
    catch(err){
        console.log("Find error to create the club : ",err.message)
        return res.status(400).json({
            success : false,
            message : "Find error to create club",
            error : err.message
        });
    }    
    finally{
        await prismaClient.$disconnect()
    }
}



let getAllClubs = async function(req,res){

    try{

        let allClubs = await prismaClient.Club.findMany() ;

        return res.status(200).json({
            success: true,
            data: allClubs
        });

    }
    catch(err){
        console.log("Find error to get clubs : ",err.message)
        return res.status(400).json({
            success : false,
            message : "Find error to get clubs",
            error : err.message
        });
    }
    finally{
        await prismaClient.$disconnect()
    }

}



let getSingleClub = async function(req,res){

    try{

        let club = await prismaClient.Club.findMany({
            where: {
                id : req.query.clubId
            }
        }) ;

        return res.status(200).json({
            success: true,
            data: club
        });

    }
    catch(err){
        console.log("Find error to get the club : ",err.message)
        return res.status(400).json({
            success : false,
            message : "Find error to get club",
            error : err.message
        });
    }
    finally{
        await prismaClient.$disconnect()
    }

}



let getSearchClub = async function (req, res) {
    try {
        const clubName  = req.body.clubName;

        if (!clubName) {
            return res.status(400).json({
                success: false,
                message: "Club search query 'clubName' is required"
            });
        }

        let club = await prismaClient.club.findMany({
            where: {
                name: {
                    contains: clubName,
                    mode: 'insensitive' // Case-insensitive search (PostgreSQL)
                }
            }
        });

        return res.status(200).json({
            success: true,
            data: club
        });

    } catch (err) {
        console.log("Find error to get the club : ", err.message);
        return res.status(400).json({
            success: false,
            message: "Find error to get club",
            error: err.message
        });
    }
};



let updateClub = async function(req, res) {
    try {
        const { clubId } = req.query;
        const { name, description, admin } = req.body;

        if (!clubId) {
            return res.status(400).json({
                success: false,
                message: "Club ID is required"
            });
        }

        const existingClub = await prismaClient.Club.findUnique({
            where: {
                id: clubId
            }
        });

        if (!existingClub) {
            return res.status(404).json({
                success: false,
                message: "Club not found with the provided ID"
            });
        }

        let user = null;
        let normalizedAdmin = undefined;

        if (admin !== undefined && admin !== null && admin.trim() !== "") {
            normalizedAdmin = admin.trim().toLowerCase();

            user = await prismaClient.User.findFirst({
                where: {
                    email: normalizedAdmin
                }
            });

            if (!user) {
                return res.status(404).json({
                    success: false,
                    message: "User email not found to set Admin"
                });
            }

            // remove ADMIN role from previous admin(s) of this club
            await prismaClient.User.updateMany({
                where: {
                    clubId: clubId,
                    NOT: {
                        id: user.id
                    }
                },
                data: {
                    role: "STUDENT",
                    clubId: null
                }
            });

            // assign ADMIN role to the new admin
            await prismaClient.User.update({
                where: {
                    id: user.id
                },
                data: {
                    role: "ADMIN",
                    clubId: clubId
                }
            });
        }

        const profileImageURL = req.file && req.file.path ? req.file.path : undefined;

        const updatedClub = await prismaClient.Club.update({
            where: {
                id: clubId
            },
            data: {
                ...(name && { name }),
                ...(description !== undefined && { description }),
                ...(profileImageURL && { profileImage: profileImageURL }),
                ...(normalizedAdmin !== undefined && { admin: normalizedAdmin })
            }
        });

        if (normalizedAdmin && user) {
            let emailBody = processAdminAppointmentEmail(user.name, updatedClub.name, "http://localhost:5173/");
            let isSendEmail = await sendEmail(normalizedAdmin, "Admin Appointment Mail", emailBody);

            if (isSendEmail.success) {
                return res.status(200).json({
                    success: true,
                    message: "Club updated successfully and mail send successfully",
                    data: updatedClub
                });
            } else {
                return res.status(200).json({
                    success: true,
                    message: "Club updated successfully but mail not send.",
                    data: updatedClub
                });
            }
        }

        return res.status(200).json({
            success: true,
            message: "Club updated successfully",
            data: updatedClub
        });

    } catch (err) {
        console.log("Find error to update the club : ", err.message);

        if (err.code === 'P2025') {
            return res.status(404).json({
                success: false,
                message: "Club not found with the provided ID"
            });
        }

        return res.status(400).json({
            success: false,
            message: "Find error to update club",
            error: err.message
        });
    }
};


let deleteClub = async function(req, res) {
    try {
        const { clubId } = req.query; 

        if (!clubId) {
            return res.status(400).json({
                success: false,
                message: "Club ID is required"
            });
        }

        const deletedClub = await prismaClient.$transaction(async (tx) => {
            await tx.User.updateMany({
                where: { clubId },
                data: {
                    role: "STUDENT",
                    clubId: null
                }
            });

            return tx.Club.delete({
                where: {
                    id: clubId
                }
            });
        });

        return res.status(200).json({
            success: true,
            message: "Club deleted successfully",
            data: deletedClub
        });

    } catch (err) {
        console.log("Find error to delete the club : ", err.message);

        if (err.code === 'P2025') {
            return res.status(404).json({
                success: false,
                message: "Club not found with the provided ID"
            });
        }

        return res.status(400).json({
            success: false,
            message: "Find error to delete club",
            error: err.message
        });
    }
};

let deleteUser = async function(req, res) {
    try {
        const { userId } = req.query;

        if (!userId) {
            return res.status(400).json({
                success: false,
                message: "User ID is required"
            });
        }

        const existingUser = await prismaClient.User.findUnique({
            where: { id: userId }
        });

        if (!existingUser) {
            return res.status(404).json({
                success: false,
                message: "User not found with the provided ID"
            });
        }

        const deletedUser = await prismaClient.$transaction(async (tx) => {
            // If this user is assigned as an admin of any club, clear that assignment
            await tx.Club.updateMany({
                where: {
                    OR: [
                        ...(existingUser.clubId ? [{ id: existingUser.clubId }] : []),
                        ...(existingUser.email ? [{ admin: existingUser.email.toLowerCase() }] : [])
                    ]
                },
                data: {
                    admin: ""
                }
            });

            return tx.User.delete({
                where: { id: userId }
            });
        });

        const { password: _pw, ...safeUser } = deletedUser;

        return res.status(200).json({
            success: true,
            message: "User deleted successfully",
            data: safeUser
        });
    } catch (err) {
        console.log("Find error to delete user : ", err.message);
        return res.status(400).json({
            success: false,
            message: "Find error to delete user",
            error: err.message
        });
    }
};




let getAllStudents = async function(req, res) {
    try {
        const students = await prismaClient.User.findMany({
            where: {
                role: "STUDENT"
            },
            include: {
                preference: true
            },
            orderBy: {
                createdAt: 'desc'
            }
        });

        const sanitized = students.map(({ password, ...rest }) => rest);

        return res.status(200).json({
            success: true,
            data: sanitized
        });
    } catch (err) {
        console.log("Find error to get students : ", err.message);
        return res.status(400).json({
            success: false,
            message: "Find error to get students",
            error: err.message
        });
    } finally {
        await prismaClient.$disconnect();
    }
};

let getAllAdmins = async function(req, res) {
    try {
        const admins = await prismaClient.User.findMany({
            where: {
                role: "ADMIN"
            },
            include: {
                club: true,
                preference: true
            },
            orderBy: {
                name: 'asc'
            }
        });

        const sanitized = admins.map(({ password, ...rest }) => rest);

        return res.status(200).json({
            success: true,
            data: sanitized
        });
    } catch (err) {
        console.log("Find error to get admins : ", err.message);
        return res.status(400).json({
            success: false,
            message: "Find error to get admins",
            error: err.message
        });
    } finally {
        await prismaClient.$disconnect();
    }
};

let getDashboardAnalytics = async function(req, res) {
    try {
        const [regStatusGroups, paymentAgg, attendanceCount, confirmedRegs] = await Promise.all([
            prismaClient.Registration.groupBy({
                by: ['status'],
                _count: { _all: true }
            }),
            prismaClient.Payment.aggregate({
                where: { status: 'SUCCESS' },
                _sum: { amount: true },
                _count: { _all: true }
            }),
            prismaClient.Attendance.count(),
            prismaClient.Registration.findMany({
                where: { status: 'CONFIRMED' },
                select: {
                    event: {
                        select: { clubId: true }
                    }
                }
            })
        ]);

        const regCounts = { total: 0, confirmed: 0, pending: 0, cancelled: 0 };
        for (const row of regStatusGroups) {
            const c = row._count._all || 0;
            regCounts.total += c;
            if (row.status === 'CONFIRMED') regCounts.confirmed = c;
            else if (row.status === 'PENDING') regCounts.pending = c;
            else if (row.status === 'CANCELLED') regCounts.cancelled = c;
        }

        const registrationsByClub = {};
        for (const r of confirmedRegs) {
            const cid = r.event && r.event.clubId;
            if (cid) {
                registrationsByClub[cid] = (registrationsByClub[cid] || 0) + 1;
            }
        }

        return res.status(200).json({
            success: true,
            data: {
                registrations: regCounts,
                payments: {
                    totalRevenue: Number(paymentAgg._sum.amount || 0),
                    successCount: paymentAgg._count._all || 0
                },
                attendanceCount,
                registrationsByClub
            }
        });
    } catch (err) {
        console.log("Find error to get dashboard analytics : ", err.message);
        return res.status(400).json({
            success: false,
            message: "Find error to get dashboard analytics",
            error: err.message
        });
    }
};

function escapeHtmlText(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

let sendEmailToAdmin = async function (req, res) {
    try {
        const { recipientEmail, subject, body, clubName, adminName } = req.body || {};

        const cleanEmail = typeof recipientEmail === "string" ? recipientEmail.trim() : "";
        const cleanSubject = typeof subject === "string" ? subject.trim() : "";
        const cleanBody = typeof body === "string" ? body.trim() : "";

        if (!cleanEmail || !cleanSubject || !cleanBody) {
            return res.status(400).json({
                success: false,
                message: "Recipient email, subject, and message body are required."
            });
        }

        const safeClub = escapeHtmlText(clubName || "University Club");
        const safeRecipientName = escapeHtmlText(adminName || cleanEmail);
        const safeSubject = escapeHtmlText(cleanSubject);
        const safeBodyHtml = escapeHtmlText(cleanBody).replace(/\r?\n/g, "<br />");

        const emailHtml = `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:0;background-color:#f4f6f9;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f6f9;padding:32px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:600px;background-color:#ffffff;border-radius:14px;overflow:hidden;box-shadow:0 4px 16px rgba(15,23,42,0.08);">
          <tr>
            <td style="background:linear-gradient(135deg,#0f172a 0%,#1e1b4b 60%,#ea580c 100%);padding:26px 28px;text-align:center;">
              <h1 style="color:#ffffff;margin:0;font-size:22px;font-weight:800;">Event Flow</h1>
              <p style="color:#fed7aa;margin:6px 0 0 0;font-size:11px;text-transform:uppercase;letter-spacing:1.8px;font-weight:700;">Super Admin Official Notice</p>
            </td>
          </tr>
          <tr>
            <td style="padding:30px 28px;color:#334155;font-size:14px;line-height:1.65;">
              <p style="margin:0 0 10px 0;font-size:13px;color:#64748b;">
                <strong>To:</strong> ${safeRecipientName} (${escapeHtmlText(cleanEmail)})<br />
                <strong>Club:</strong> ${safeClub}
              </p>
              <h2 style="margin:0 0 16px 0;color:#0f172a;font-size:18px;font-weight:700;border-bottom:1px solid #e2e8f0;padding-bottom:10px;">
                ${safeSubject}
              </h2>
              <div style="color:#1e293b;font-size:14px;line-height:1.7;">
                ${safeBodyHtml}
              </div>
              <p style="margin:26px 0 0 0;font-size:12px;color:#64748b;border-top:1px solid #f1f5f9;padding-top:14px;">
                Sent by <strong>Registrar / Super Admin Office</strong> • Event Flow Campus Portal
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

        const mailResult = await sendEmail(cleanEmail, cleanSubject, emailHtml);
        if (!mailResult.success) {
            return res.status(500).json({
                success: false,
                message: mailResult.error || mailResult.message || "Failed to send email."
            });
        }

        return res.status(200).json({
            success: true,
            message: `Email sent successfully to ${cleanEmail}`,
            data: mailResult
        });
    } catch (err) {
        console.error("Error sending admin email:", err.message);
        return res.status(500).json({
            success: false,
            message: "Failed to send email to club admin.",
            error: err.message
        });
    }
};

// ===== exports code ===== 

module.exports = {
    createClub,
    getAllClubs,
    getSingleClub,
    getSearchClub,
    updateClub,
    deleteClub,
    getAllStudents,
    getAllAdmins,
    deleteUser,
    getDashboardAnalytics,
    sendEmailToAdmin,
}