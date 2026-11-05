INSERT INTO customers (customer_id, name, email, city) VALUES
(6, 'Fiona Gallagher', 'fiona@example.com', 'Chicago');
INSERT INTO products (product_id, title, price, stock_quantity) VALUES
(60, 'Webcam 4K', 150.00, 15);
INSERT INTO orders (order_id, customer_id, order_date, status) VALUES
(1005, 6, '2023-12-01', 'cancelled');
INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES
(1005, 60, 1, 150.00);
