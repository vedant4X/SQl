INSERT INTO customers (customer_id, name, email, city) VALUES
(1, 'Alice Johnson', 'alice@example.com', 'New York'),
(2, 'Bob Williams', 'bob@example.com', 'San Francisco'),
(3, 'Charlie Brown', 'charlie@example.com', 'Chicago');
INSERT INTO products (product_id, title, price, stock_quantity) VALUES
(10, 'Mechanical Keyboard', 120.00, 50),
(20, 'Wireless Mouse', 45.00, 150),
(30, 'USB-C Monitor', 300.00, 20);
INSERT INTO orders (order_id, customer_id, order_date, status) VALUES
(1001, 1, '2023-10-01', 'completed'),
(1002, 2, '2023-10-05', 'completed'),
(1003, 1, '2023-10-10', 'pending');
INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES
(1001, 10, 1, 120.00),
(1001, 20, 2, 45.00),
(1002, 30, 1, 300.00),
(1003, 20, 1, 45.00);
INSERT INTO payments (payment_id, order_id, amount, payment_date) VALUES
(501, 1001, 210.00, '2023-10-01'),
(502, 1002, 300.00, '2023-10-05');
