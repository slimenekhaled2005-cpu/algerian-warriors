-- AW-TECH-003 / AW-MKT-002: read-only production preflight. Run against awproduction only.
-- No customer rows, tokens, INSERT, UPDATE, DELETE, ALTER or CREATE.
SELECT s.type, s.name, s.tbl_name, p.name AS column_name, p.type AS column_type, p.pk
FROM sqlite_schema AS s LEFT JOIN pragma_table_info(s.name) AS p
ON s.type IN ('table','view')
WHERE s.name IN ('journal_orders','journal_notification_outbox','aw_actions','aw_stock','aw_sessions','aw_challenges','aw_notice_history','aw_latest','aw_orders','join_applications','aw_meta_consent','aw_meta_jobs')
OR s.tbl_name IN ('journal_orders','journal_notification_outbox')
ORDER BY s.name,p.cid;

-- Run only if the first result confirms journal_orders.details exists.
SELECT COUNT(*) AS total_orders,
 SUM(CASE WHEN json_valid(details) THEN 1 ELSE 0 END) AS valid_json,
 SUM(CASE WHEN json_valid(details) THEN CASE WHEN json_extract(details,'$.inventoryAllocation')='journal-launch-31' THEN COALESCE(CAST(json_extract(details,'$.quantity') AS INTEGER),0) ELSE 0 END ELSE 0 END) AS allocated_units
FROM journal_orders;
