// ===== initial code =====

"use strict"

// ===== main code =====

// import all the packages 
let express = require("express")

let {upload} = require("../../utils/cloudinary.utils");
const { createClub, getAllClubs, getSingleClub, 
    getSearchClub, updateClub, deleteClub,
    getAllStudents, getAllAdmins, deleteUser, getDashboardAnalytics, sendEmailToAdmin } = require("../../controller/super_admin/super_admin.controller");
const { getClubMembers, removeClubMember } = require("../../controller/membership/membership.controller");

let superAdminRouter = express.Router() ;

superAdminRouter.post("/create-club",upload.single("profileImage"),createClub) ;
superAdminRouter.get("/all-clubs",getAllClubs);
superAdminRouter.get("/single-club",getSingleClub);
superAdminRouter.post("/search-club",getSearchClub);
superAdminRouter.put("/update-club", upload.single("profileImage"), updateClub);
superAdminRouter.delete("/delete-club", deleteClub);
superAdminRouter.get("/all-students", getAllStudents);
superAdminRouter.get("/all-admins", getAllAdmins);
superAdminRouter.delete("/delete-user", deleteUser);
superAdminRouter.get("/analytics", getDashboardAnalytics);
superAdminRouter.get("/members", getClubMembers);
superAdminRouter.delete("/remove-member", removeClubMember);
superAdminRouter.post("/send-admin-email", sendEmailToAdmin);



// ===== exports code ===== 

module.exports = superAdminRouter