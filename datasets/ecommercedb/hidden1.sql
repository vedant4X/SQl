INSERT INTO customers (customer_id, name, email, city) VALUES
(4, 'Diana Prince', 'diana@example.com', 'Seattle'),
(5, 'Edward Norton', 'edward@example.com', 'Austin');
INSERT INTO products (product_id, title, price, stock_quantity) VALUES
(40, 'Desk Mat', 25.00, 100),
(50, 'Laptop Stand', 60.00, 0);
INSERT INTO orders (order_id, customer_id, order_date, status) VALUES
(1004, 4, '2023-11-01', 'completed');
INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES
(1004, 40, 4, 25.00);
INSERT INTO payments (payment_id, order_id, amount, payment_date) VALUES
(503, 1004, 100.00, '2023-11-01');
