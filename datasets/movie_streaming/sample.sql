INSERT INTO movie_streaming_primary (id, name, created_at) VALUES (1, 'Alpha Unit', '2022-01-01'), (2, 'Beta Unit', '2022-02-01');
INSERT INTO movie_streaming_categories (category_id, category_name) VALUES (10, 'General'), (20, 'Premium');
INSERT INTO movie_streaming_records (record_id, primary_id, category_id, amount, record_date, status) VALUES
(101, 1, 10, 450.00, '2023-01-15', 'active'),
(102, 1, 20, 1200.50, '2023-02-20', 'completed'),
(103, 2, 10, 300.00, '2023-03-10', 'active');
INSERT INTO movie_streaming_audit (audit_id, record_id, notes, action_date) VALUES
(1, 101, 'Initial verified', '2023-01-15'),
(2, 102, 'Settlement processed', '2023-02-20');
