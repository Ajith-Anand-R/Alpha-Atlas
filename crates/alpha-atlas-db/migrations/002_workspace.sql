CREATE TABLE IF NOT EXISTS synced_workspace (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    revision INTEGER NOT NULL CHECK(revision > 0),
    snapshot TEXT NOT NULL CHECK(json_valid(snapshot))
);

CREATE TABLE IF NOT EXISTS career_resources (
    id TEXT PRIMARY KEY,
    company TEXT NOT NULL,
    title TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('official', 'candidate_report')),
    source TEXT NOT NULL,
    summary TEXT NOT NULL
);
INSERT INTO career_resources VALUES
    ('tcs-it', 'TCS', 'TCS iON NQT IT', 'official',
     'https://www.tcsion.com/hub/national-qualifier-test/it-career-readiness-pack/',
     'The IT assessment covers foundational aptitude, advanced reasoning and coding. The provider publishes the test breakdown.'),
    ('tcs-cognitive', 'TCS', 'TCS iON NQT Cognitive', 'official',
     'https://www.tcsion.com/hub/national-qualifier-test/cognitive-ability/',
     'The cognitive assessment covers quantitative, language and reasoning skills. The provider page links to a sample test.'),
    ('zoho-careers', 'Zoho', 'Zoho careers and candidate portal', 'official',
     'https://www.zoho.com/careers/',
     'Zoho publishes open roles and offers candidate portal notifications.'),
    ('zoho-campus-2024', 'Zoho', 'Software developer campus interview report, 2024', 'candidate_report',
     'https://www.geeksforgeeks.org/interview-experiences/zoho-interview-experience-for-software-developer-on-campus-2024/',
     'One candidate described programming questions, a console application exercise and discussion of their projects.')
ON CONFLICT(id) DO NOTHING;
