UPDATE nhantri_exams
SET embed_room_url = REPLACE(embed_room_url, 'https://thuvientks.quocduy240.workers.dev', 'https://thuvien.toankhaisang.app'),
    updated_at = CURRENT_TIMESTAMP
WHERE embed_room_url LIKE '%thuvientks.quocduy240.workers.dev%';

UPDATE nhantri_exams
SET sections_json = REPLACE(sections_json, 'https://thuvientks.quocduy240.workers.dev', 'https://thuvien.toankhaisang.app'),
    updated_at = CURRENT_TIMESTAMP
WHERE sections_json LIKE '%thuvientks.quocduy240.workers.dev%';
