SET search_path = course_recovery42, pg_catalog;

CREATE VIEW recovery_points AS
SELECT boundary.event_name AS boundary, sale.accepted_order AS order_id
FROM events AS boundary
JOIN events AS sale ON sale.event_time < boundary.event_time
WHERE boundary.event_name IN ('snapshot', 'both orders deleted')
  AND sale.accepted_order IS NOT NULL;

SELECT boundary, order_id FROM recovery_points ORDER BY boundary, order_id;
