"use strict";

const prismaClient = require("../../utils/prisma.utils");

const membershipDelegate = () => prismaClient.clubMembership || prismaClient.ClubMembership;
const userDelegate = () => prismaClient.user || prismaClient.User;
const clubDelegate = () => prismaClient.club || prismaClient.Club;

/**
 * Join a university club as a member.
 */
const joinClub = async (req, res) => {
  try {
    const userId = req.user?.id || req.body?.userId || req.query?.userId;
    const clubId = req.body?.clubId || req.query?.clubId;

    if (!userId || !clubId) {
      return res.status(400).json({
        success: false,
        message: "Both userId and clubId are required to join a club.",
      });
    }

    const [user, club] = await Promise.all([
      userDelegate().findUnique({
        where: { id: userId },
        select: { id: true, name: true, email: true, role: true },
      }),
      clubDelegate().findUnique({ where: { id: clubId } }),
    ]);

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }
    if (!club) {
      return res.status(404).json({ success: false, message: "Club not found." });
    }

    if (
      club.admin &&
      user.email &&
      club.admin.trim().toLowerCase() === user.email.trim().toLowerCase()
    ) {
      return res.status(403).json({
        success: false,
        message: `You are the Club Admin of ${club.name}, so you cannot join your own club as a member.`,
      });
    }

    const existing = await membershipDelegate().findUnique({
      where: { userId_clubId: { userId, clubId } },
      include: { club: true },
    });

    if (existing) {
      return res.status(200).json({
        success: true,
        alreadyMember: true,
        message: `You are already a member of ${club.name}.`,
        data: existing,
      });
    }

    const created = await membershipDelegate().create({
      data: { userId, clubId },
      include: { club: true },
    });

    return res.status(201).json({
      success: true,
      message: `Successfully joined ${club.name} as a member! You now receive a 10% discount on paid events hosted by this club.`,
      data: created,
    });
  } catch (err) {
    console.error("Error joining club:", err.message);
    return res.status(500).json({
      success: false,
      message: "Failed to join club.",
      error: err.message,
    });
  }
};

/**
 * Leave a joined university club — blocked for students.
 * Students cannot leave a club on their own; only the Club Admin can remove a member.
 */
const leaveClub = async (_req, res) => {
  return res.status(403).json({
    success: false,
    message: "Students cannot leave a club on their own. Only the Club Admin can remove a member from this club.",
  });
};

/**
 * Remove a student/member from a club (Club Admin only).
 */
const removeClubMember = async (req, res) => {
  try {
    const clubId = req.query?.clubId || req.body?.clubId;
    const memberUserId = req.query?.memberUserId || req.query?.userId || req.body?.memberUserId || req.body?.userId;
    const actingUserId = req.user?.id || req.query?.adminUserId || req.body?.adminUserId;

    if (!clubId || !memberUserId) {
      return res.status(400).json({
        success: false,
        message: "Both clubId and memberUserId are required.",
      });
    }

    if (!actingUserId) {
      return res.status(401).json({
        success: false,
        message: "Club Admin authentication is required to remove a member.",
      });
    }

    const [club, actingUser] = await Promise.all([
      clubDelegate().findUnique({ where: { id: String(clubId) } }),
      userDelegate().findUnique({
        where: { id: String(actingUserId) },
        select: { id: true, email: true, role: true },
      }),
    ]);

    if (!club) {
      return res.status(404).json({ success: false, message: "Club not found." });
    }

    if (!actingUser || actingUser.role !== "ADMIN") {
      return res.status(403).json({
        success: false,
        message: "Only a Club Admin can remove members from a club.",
      });
    }

    if (
      club.admin &&
      actingUser.email &&
      club.admin.trim().toLowerCase() !== actingUser.email.trim().toLowerCase()
    ) {
      return res.status(403).json({
        success: false,
        message: "You can only remove members from the club you administer.",
      });
    }

    const deleted = await membershipDelegate().deleteMany({
      where: {
        clubId: String(clubId),
        userId: String(memberUserId),
      },
    });

    if (deleted.count === 0) {
      return res.status(404).json({
        success: false,
        message: "Club membership record not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Member removed from club successfully.",
    });
  } catch (err) {
    console.error("Error removing club member:", err.message);
    return res.status(500).json({
      success: false,
      message: "Failed to remove club member.",
      error: err.message,
    });
  }
};

/**
 * List all clubs joined by the logged-in user/student.
 */
const getMyClubs = async (req, res) => {
  try {
    const userId = req.user?.id || req.query?.userId || req.body?.userId;

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "userId is required.",
      });
    }

    const memberships = await membershipDelegate().findMany({
      where: { userId },
      include: {
        club: true,
      },
      orderBy: { joinedAt: "desc" },
    });

    return res.status(200).json({
      success: true,
      count: memberships.length,
      data: memberships,
    });
  } catch (err) {
    console.error("Error fetching joined clubs:", err.message);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch joined clubs.",
      error: err.message,
    });
  }
};

/**
 * List all student/user members belonging to a specific club (for Club Admin & Super Admin).
 */
const getClubMembers = async (req, res) => {
  try {
    const { clubId } = req.query;

    if (!clubId) {
      return res.status(400).json({
        success: false,
        message: "clubId query parameter is required.",
      });
    }

    const memberships = await membershipDelegate().findMany({
      where: { clubId: String(clubId) },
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
                graduationYear: true,
                department: true,
              },
            },
          },
        },
      },
      orderBy: { joinedAt: "desc" },
    });

    return res.status(200).json({
      success: true,
      count: memberships.length,
      data: memberships,
    });
  } catch (err) {
    console.error("Error fetching club members:", err.message);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch club members.",
      error: err.message,
    });
  }
};

module.exports = {
  joinClub,
  leaveClub,
  removeClubMember,
  getMyClubs,
  getClubMembers,
};
