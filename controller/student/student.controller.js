// ===== initial code =====

"use strict"

// ===== main code =====

// import all the packages 
let prismaClient = require("../../utils/prisma.utils") ;
let {encryptData} = require("../../utils/encrytion.utils");
const sendEmail = require("../../utils/email.utils");
const processSignupEmail = require("../../helpers/mail/signup.mail");

// all the controllers 

let postSignup = async function(req,res){

    try{
        let {studentId,name,email,password,phone,department,
            hobbies,interests,preferredTags,graduationYear,bio} = req.body ;

        if (!name || !name.trim() || !email || !email.trim() || !password) {
            return res.status(400).json({
                success: false,
                message: "Full Name, Email Address, and Password are required"
            });
        }

        const cleanEmail = email.trim().toLowerCase();
        const cleanName = name.trim();
        const cleanStudentId = studentId && String(studentId).trim() ? String(studentId).trim() : null;
        const cleanPhone = phone && String(phone).trim() ? String(phone).trim() : null;
        const cleanDepartment = department && String(department).trim() ? String(department).trim() : null;
        const cleanBio = bio && String(bio).trim() ? String(bio).trim() : null;
        const parsedGradYear = graduationYear ? Number.parseInt(graduationYear, 10) : undefined;

        let existEmail = await prismaClient.User.findFirst({
            where : {
                email : {
                    equals: cleanEmail,
                    mode: "insensitive"
                }
            }
        }) ;

        if (existEmail){
            return res.status(400).json({
                success : false,
                message : "An account with this email address already exists"
            });
        }

        if (cleanStudentId) {
            let existStudentId = await prismaClient.User.findUnique({
                where: { studentId: cleanStudentId }
            });
            if (existStudentId) {
                return res.status(400).json({
                    success: false,
                    message: "An account with this Student ID already exists"
                });
            }
        }

        const encryptionResult = await encryptData(password);

        if (!encryptionResult.success) {
            return res.status(500).json({
                success: false,
                message: encryptionResult.error || "Failed to encrypt password"
            });
        }

        const { newUser, newStudentPreference } = await prismaClient.$transaction(async (tx) => {
            const createdUser = await tx.User.create({
                data : {
                    studentId: cleanStudentId,
                    name: cleanName,
                    email: cleanEmail,
                    password: encryptionResult.data,
                    department: cleanDepartment,
                    phone: cleanPhone
                }
            });

            const createdPref = await tx.StudentPreference.create({
                data : {
                    userId : createdUser.id,
                    hobbies: Array.isArray(hobbies) ? hobbies : [],
                    interests: Array.isArray(interests) ? interests : [],
                    preferredTags: Array.isArray(preferredTags) ? preferredTags : [],
                    department: cleanDepartment,
                    graduationYear: Number.isNaN(parsedGradYear) ? undefined : parsedGradYear,
                    bio: cleanBio
                }
            });

            return { newUser: createdUser, newStudentPreference: createdPref };
        });

        let emailBody = processSignupEmail(cleanName,cleanEmail,cleanStudentId,"http://localhost:5173/");
        let isSendEmail = await sendEmail(cleanEmail,"User Signup Mail",emailBody);

        const { password: _pw, ...safeUser } = newUser;

        if (isSendEmail.success){
            return res.status(201).json({
                success : true ,
                message : "new user created successfully",
                data : {
                    newUser: safeUser,
                    newStudentPreference
                }
            })
        }
        else{
            return res.status(201).json({
                success : true ,
                message : "new user created successfully but email not send",
                data : {
                    newUser: safeUser,
                    newStudentPreference
                }
            })
        }

    }
    catch(err){

        console.log("find error to signup:", err.message)
        if (err.code === "P2002") {
            const target = Array.isArray(err.meta?.target) ? err.meta.target.join(", ") : String(err.meta?.target || "field");
            return res.status(400).json({
                success: false,
                message: `Duplicate value for ${target}. Please use a unique email and Student ID.`,
                error: err.message
            });
        }
        return res.status(400).json({
            success : false,
            message : err.message || "Find error to signup",
            error : err.message

        });

    }
}


let updateProfile = async function(req, res) {
    try {
        const { userId } = req.query; 
        let {
            name,
            phone,
            department,
            hobbies,
            interests,
            preferredTags,
            graduationYear,
            bio
        } = req.body;

        if (!userId) {
            return res.status(400).json({
                success: false,
                message: "User ID is required"
            });
        }

        const updatedUser = await prismaClient.User.update({
            where: {
                id: userId
            },
            data: {
                ...(name && { name }),
                ...(phone !== undefined && { phone }),
                ...(department !== undefined && { department })
            }
        });

        const updatedPreference = await prismaClient.StudentPreference.upsert({
            where: {
                userId: userId
            },
            update: {
                ...(hobbies !== undefined && { hobbies }),
                ...(interests !== undefined && { interests }),
                ...(preferredTags !== undefined && { preferredTags }),
                ...(department !== undefined && { department }),
                ...(graduationYear && { graduationYear: Number.parseInt(graduationYear) }),
                ...(bio !== undefined && { bio })
            },
            create: {
                userId: userId,
                hobbies: hobbies || [],
                interests: interests || [],
                preferredTags: preferredTags || [],
                department,
                graduationYear: graduationYear ? Number.parseInt(graduationYear) : undefined,
                bio
            }
        });

        const { password, ...userWithoutPassword } = updatedUser;

        return res.status(200).json({
            success: true,
            message: "User profile updated successfully",
            data: {
                user: userWithoutPassword,
                preference: updatedPreference
            }
        });

    } catch (err) {
        console.log("Error updating profile: ", err.message);

        if (err.code === 'P2025') {
            return res.status(404).json({
                success: false,
                message: "User not found with the provided ID"
            });
        }

        return res.status(400).json({
            success: false,
            message: "Failed to update profile",
            error: err.message
        });
    }
};


let getProfile = async function(req, res) {
    try {
        const { userId, email } = req.query;

        if (!userId && !email) {
            return res.status(400).json({
                success: false,
                message: "User ID or Email is required"
            });
        }

        const user = await prismaClient.User.findFirst({
            where: {
                ...(userId ? { id: userId } : {}),
                ...(email ? { email: email.trim().toLowerCase() } : {})
            },
            include: {
                preference: true,
                club: true
            }
        });

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        const { password, ...userWithoutPassword } = user;

        return res.status(200).json({
            success: true,
            data: userWithoutPassword
        });
    } catch (err) {
        console.log("Error fetching profile: ", err.message);
        return res.status(400).json({
            success: false,
            message: "Failed to fetch profile",
            error: err.message
        });
    } finally {
        await prismaClient.$disconnect();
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
        console.log("Error getting students: ", err.message);
        return res.status(400).json({
            success: false,
            message: "Failed to get students",
            error: err.message
        });
    } finally {
        await prismaClient.$disconnect();
    }
};

let getMyRegistrations = async function(req, res) {
    try {
        const userId = req.user?.id || req.query.userId || req.body.userId;

        if (!userId) {
            return res.status(400).json({
                success: false,
                message: "User ID is required"
            });
        }

        const registrationDelegate = prismaClient.registration || prismaClient.Registration;

        const registrations = await registrationDelegate.findMany({
            where: {
                userId,
                status: "CONFIRMED"
            },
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
    } catch (err) {
        console.error("Error fetching student registrations: ", err.message);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch student registrations",
            error: err.message
        });
    }
};

// ===== exports code ===== 

module.exports = {
    postSignup,
    updateProfile,
    getProfile,
    getAllStudents,
    getMyRegistrations,
};