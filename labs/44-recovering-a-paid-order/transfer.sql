SET search_path = course_recovery44, pg_catalog;
TRUNCATE payment_links, orders, receipts, captures, unresolved, provider_requests;
INSERT INTO receipts VALUES
  ('slip-W9', 'W9', 'workshop-W9', 'ch_workshop', 7, 'Saturday classroom',
   'WORKSHOP', 1, 80000, 80000, 'inr');
INSERT INTO captures VALUES ('ch_workshop', 'workshop-W9', true, 80000, 'inr');
