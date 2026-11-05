INSERT INTO hospital_primary (id, name, created_at) VALUES (5, 'Epsilon Unit', '2022-05-01');
INSERT INTO hospital_categories (category_id, category_name) VALUES (10, 'General');
INSERT INTO hospital_records (record_id, primary_id, category_id, amount, record_date, status) VALUES
(301, 5, 10, 150.00, '2023-06-01', 'cancelled');
