INSERT INTO movie_streaming_primary (id, name, created_at) VALUES (3, 'Gamma Unit', '2022-03-01'), (4, 'Delta Unit', '2022-04-01');
INSERT INTO movie_streaming_categories (category_id, category_name) VALUES (10, 'General'), (30, 'Enterprise');
INSERT INTO movie_streaming_records (record_id, primary_id, category_id, amount, record_date, status) VALUES
(201, 3, 30, 5000.00, '2023-05-01', 'completed'),
(202, 4, 10, 0.00, '2023-05-15', 'pending');
INSERT INTO movie_streaming_audit (audit_id, record_id, notes, action_date) VALUES
(3, 201, 'Enterprise review passed', '2023-05-01');
