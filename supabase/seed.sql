-- Hojohborolo (Kernel 1.0) — Idempotent Roster Seed SQL
-- Safe to run directly in Supabase SQL Editor (after 001_init.sql) or PostgreSQL
-- without deleting any existing votes.

BEGIN;

-- 1. Upsert all 20 finalist teams
INSERT INTO teams (id, team_number, name, project_title) VALUES
  ('team-01', 1, 'The outliers', ''),
  ('team-02', 2, 'Team Nova', ''),
  ('team-03', 3, 'Boroline', ''),
  ('team-04', 4, 'CODE4CE', ''),
  ('team-05', 5, 'Nothing', ''),
  ('team-06', 6, 'SuperDevs', ''),
  ('team-07', 7, 'JU Nexus', ''),
  ('team-08', 8, 'Nobizuka', ''),
  ('team-09', 9, 'Xmen', ''),
  ('team-10', 10, 'Topse Techies', ''),
  ('team-11', 11, 'NEXT GEN', ''),
  ('team-12', 12, 'Synapse', ''),
  ('team-13', 13, 'Apex', ''),
  ('team-14', 14, 'Moonknights', ''),
  ('team-15', 15, 'Byte Me', ''),
  ('team-16', 16, 'Team Codevolt', ''),
  ('team-17', 17, 'Bengal Brothers', ''),
  ('team-18', 18, 'SpineX', ''),
  ('team-19', 19, 'Skill_Issue', ''),
  ('team-20', 20, 'Nova Strikers', '')
ON CONFLICT (id) DO UPDATE
SET team_number = EXCLUDED.team_number,
    name = EXCLUDED.name,
    project_title = EXCLUDED.project_title;

-- 2. Initialize public vote progress counters
INSERT INTO team_vote_progress (team_id, peer_votes_count, admin_votes_count)
SELECT id, 0, 0 FROM teams
ON CONFLICT (team_id) DO NOTHING;

-- 3. Remove outdated team leader emails if a team's leader email changed
DELETE FROM accounts
WHERE team_id IS NOT NULL
  AND email NOT IN (
    'banerjeerithisha@gmail.com',
    '2025arghyadeep@gmail.com',
    'rounakdgp2006@gmail.com',
    'biswasshreyan873@gmail.com',
    'amitabhdey101@gmail.com',
    'raunak20904@gmail.com',
    'ariyan.official101@gmail.com',
    'kundusrijita371@gmail.com',
    'rk0356335@gmail.com',
    'krishnanghorai@gmail.com',
    'paulanushka86@gmail.com',
    'myselfprakash2006@gmail.com',
    'tamajit.ghosh.13@gmail.com',
    'souryadeep.dutta.26@aot.edu.in',
    'ayushpaul200726@gmail.com',
    'sarkaranupriya2006@gmail.com',
    'garuarnab24@gmail.com',
    'subhamkundu444@gmail.com',
    'debajitpal.380718@gmail.com',
    'souvik.roy.26@aot.edu.in'
  );

-- 4. Upsert all 20 Team Leader + 2 OC Admin accounts
INSERT INTO accounts (email, role, display_name, team_id, access_code) VALUES
  ('banerjeerithisha@gmail.com', 'team', 'Rithisha Banerjee', 'team-01', 'theoutliers'),
  ('2025arghyadeep@gmail.com', 'team', 'Arghyadeep Bag', 'team-02', 'teamnova'),
  ('rounakdgp2006@gmail.com', 'team', 'Rounak Dasgupta', 'team-03', 'boroline'),
  ('biswasshreyan873@gmail.com', 'team', 'Shreyan Biswas', 'team-04', 'code4ce'),
  ('amitabhdey101@gmail.com', 'team', 'Amitabh Dey', 'team-05', 'nothing'),
  ('raunak20904@gmail.com', 'team', 'Raunak Roy', 'team-06', 'superdevs'),
  ('ariyan.official101@gmail.com', 'team', 'Ariyan Aktar', 'team-07', 'junexus'),
  ('kundusrijita371@gmail.com', 'team', 'Srijita Kundu', 'team-08', 'nobizuka'),
  ('rk0356335@gmail.com', 'team', 'Sanbit Ghosh', 'team-09', 'xmen'),
  ('krishnanghorai@gmail.com', 'team', 'Sanket Ghorai', 'team-10', 'topsetechies'),
  ('paulanushka86@gmail.com', 'team', 'Anushka Paul', 'team-11', 'nextgen'),
  ('myselfprakash2006@gmail.com', 'team', 'Prakash Kumar', 'team-12', 'synapse'),
  ('tamajit.ghosh.13@gmail.com', 'team', 'Tamajit Ghosh', 'team-13', 'apex'),
  ('souryadeep.dutta.26@aot.edu.in', 'team', 'Souryadeep Dutta', 'team-14', 'moonknights'),
  ('ayushpaul200726@gmail.com', 'team', 'Ayush Paul', 'team-15', 'byteme'),
  ('sarkaranupriya2006@gmail.com', 'team', 'Anupriya Sarkar', 'team-16', 'teamcodevolt'),
  ('garuarnab24@gmail.com', 'team', 'Arnab Garu', 'team-17', 'bengalbrothers'),
  ('subhamkundu444@gmail.com', 'team', 'Subham Kundu', 'team-18', 'spinex'),
  ('debajitpal.380718@gmail.com', 'team', 'Debajit Pal', 'team-19', 'skill_issue'),
  ('souvik.roy.26@aot.edu.in', 'team', 'Souvik Roy', 'team-20', 'novastrikers'),
  ('rajdeepdhar.dev@gmail.com', 'admin', 'Rajdeep Dhar', NULL, 'admin'),
  ('ankitroy72006@gmail.com', 'admin', 'Ankit Roy', NULL, 'admin')
ON CONFLICT (email) DO UPDATE
SET role = EXCLUDED.role,
    display_name = EXCLUDED.display_name,
    team_id = EXCLUDED.team_id,
    access_code = EXCLUDED.access_code;

-- 5. Remove any accounts not in the active 22-account roster
DELETE FROM accounts
WHERE email NOT IN (
  'banerjeerithisha@gmail.com',
  '2025arghyadeep@gmail.com',
  'rounakdgp2006@gmail.com',
  'biswasshreyan873@gmail.com',
  'amitabhdey101@gmail.com',
  'raunak20904@gmail.com',
  'ariyan.official101@gmail.com',
  'kundusrijita371@gmail.com',
  'rk0356335@gmail.com',
  'krishnanghorai@gmail.com',
  'paulanushka86@gmail.com',
  'myselfprakash2006@gmail.com',
  'tamajit.ghosh.13@gmail.com',
  'souryadeep.dutta.26@aot.edu.in',
  'ayushpaul200726@gmail.com',
  'sarkaranupriya2006@gmail.com',
  'garuarnab24@gmail.com',
  'subhamkundu444@gmail.com',
  'debajitpal.380718@gmail.com',
  'souvik.roy.26@aot.edu.in',
  'rajdeepdhar.dev@gmail.com',
  'ankitroy72006@gmail.com'
);

COMMIT;
