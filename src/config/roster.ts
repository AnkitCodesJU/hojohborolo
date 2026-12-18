/**
 * Hojohborolo (Kernel 1.0) — Whitelisted Roster Configuration
 *
 * SECURITY WARNING:
 *   NEVER import this file from any `'use client'` module! It holds plaintext
 *   access codes and is strictly for server-side seeding (`npm run db:seed` or
 *   local `USE_MEMORY_DB=true` mode).
 */

export interface AdminSeed {
  email: string;
  displayName: string;
  accessCode: string;
}

export interface TeamSeed {
  id: string;
  teamNumber: number;
  name: string;
  projectTitle: string;
  leaderName: string;
  leaderEmail: string;
  accessCode: string;
}

export const ADMIN_ROSTER: readonly AdminSeed[] = [
  {
    email: "rajdeepdhar.dev@gmail.com",
    displayName: "Rajdeep Dhar",
    accessCode: "admin",
  },
  {
    email: "ankitroy72006@gmail.com",
    displayName: "Ankit Roy",
    accessCode: "admin",
  },
];

export const TEAM_ROSTER: readonly TeamSeed[] = [
  {
    id: "team-01",
    teamNumber: 1,
    name: "The outliers",
    projectTitle: "",
    leaderName: "Rithisha Banerjee",
    leaderEmail: "banerjeerithisha@gmail.com",
    accessCode: "theoutliers",
  },
  {
    id: "team-02",
    teamNumber: 2,
    name: "Team Nova",
    projectTitle: "",
    leaderName: "Arghyadeep Bag",
    leaderEmail: "2025arghyadeep@gmail.com",
    accessCode: "teamnova",
  },
  {
    id: "team-03",
    teamNumber: 3,
    name: "Boroline",
    projectTitle: "",
    leaderName: "Rounak Dasgupta",
    leaderEmail: "rounakdgp2006@gmail.com",
    accessCode: "boroline",
  },
  {
    id: "team-04",
    teamNumber: 4,
    name: "CODE4CE",
    projectTitle: "",
    leaderName: "Shreyan Biswas",
    leaderEmail: "biswasshreyan873@gmail.com",
    accessCode: "code4ce",
  },
  {
    id: "team-05",
    teamNumber: 5,
    name: "Nothing",
    projectTitle: "",
    leaderName: "Amitabh Dey",
    leaderEmail: "amitabhdey101@gmail.com",
    accessCode: "nothing",
  },
  {
    id: "team-06",
    teamNumber: 6,
    name: "SuperDevs",
    projectTitle: "",
    leaderName: "Raunak Roy",
    leaderEmail: "raunak20904@gmail.com",
    accessCode: "superdevs",
  },
  {
    id: "team-07",
    teamNumber: 7,
    name: "JU Nexus",
    projectTitle: "",
    leaderName: "Ariyan Aktar",
    leaderEmail: "ariyan.official101@gmail.com",
    accessCode: "junexus",
  },
  {
    id: "team-08",
    teamNumber: 8,
    name: "Nobizuka",
    projectTitle: "",
    leaderName: "Srijita Kundu",
    leaderEmail: "kundusrijita371@gmail.com",
    accessCode: "nobizuka",
  },
  {
    id: "team-09",
    teamNumber: 9,
    name: "Xmen",
    projectTitle: "",
    leaderName: "Sanbit Ghosh",
    leaderEmail: "rk0356335@gmail.com",
    accessCode: "xmen",
  },
  {
    id: "team-10",
    teamNumber: 10,
    name: "Topse Techies",
    projectTitle: "",
    leaderName: "Sanket Ghorai",
    leaderEmail: "krishnanghorai@gmail.com",
    accessCode: "topsetechies",
  },
  {
    id: "team-11",
    teamNumber: 11,
    name: "NEXT GEN",
    projectTitle: "",
    leaderName: "Anushka Paul",
    leaderEmail: "paulanushka86@gmail.com",
    accessCode: "nextgen",
  },
  {
    id: "team-12",
    teamNumber: 12,
    name: "Synapse",
    projectTitle: "",
    leaderName: "Prakash Kumar",
    leaderEmail: "myselfprakash2006@gmail.com",
    accessCode: "synapse",
  },
  {
    id: "team-13",
    teamNumber: 13,
    name: "Apex",
    projectTitle: "",
    leaderName: "Tamajit Ghosh",
    leaderEmail: "tamajit.ghosh.13@gmail.com",
    accessCode: "apex",
  },
  {
    id: "team-14",
    teamNumber: 14,
    name: "Moonknights",
    projectTitle: "",
    leaderName: "Souryadeep Dutta",
    leaderEmail: "souryadeep.dutta.26@aot.edu.in",
    accessCode: "moonknights",
  },
  {
    id: "team-15",
    teamNumber: 15,
    name: "Byte Me",
    projectTitle: "",
    leaderName: "Ayush Paul",
    leaderEmail: "ayushpaul200726@gmail.com",
    accessCode: "byteme",
  },
  {
    id: "team-16",
    teamNumber: 16,
    name: "Team Codevolt",
    projectTitle: "",
    leaderName: "Anupriya Sarkar",
    leaderEmail: "sarkaranupriya2006@gmail.com",
    accessCode: "teamcodevolt",
  },
  {
    id: "team-17",
    teamNumber: 17,
    name: "Bengal Brothers",
    projectTitle: "",
    leaderName: "Arnab Garu",
    leaderEmail: "garuarnab24@gmail.com",
    accessCode: "bengalbrothers",
  },
  {
    id: "team-18",
    teamNumber: 18,
    name: "SpineX",
    projectTitle: "",
    leaderName: "Subham Kundu",
    leaderEmail: "subhamkundu444@gmail.com",
    accessCode: "spinex",
  },
  {
    id: "team-19",
    teamNumber: 19,
    name: "Skill_Issue",
    projectTitle: "",
    leaderName: "Debajit Pal",
    leaderEmail: "debajitpal.380718@gmail.com",
    accessCode: "skill_issue",
  },
  {
    id: "team-20",
    teamNumber: 20,
    name: "Nova Strikers",
    projectTitle: "",
    leaderName: "Souvik Roy",
    leaderEmail: "souvik.roy.26@aot.edu.in",
    accessCode: "novastrikers",
  },
];
