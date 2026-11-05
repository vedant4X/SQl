INSERT INTO departments (department_id, name) VALUES (1, 'Engineering'), (2, 'Finance'), (3, 'Marketing'), (4, 'Legal');
INSERT INTO employees (employee_id, department_id, first_name, last_name, hire_date) VALUES
(201, 1, 'Eva', 'Green', '2019-11-01'),
(202, 1, 'Frank', 'White', '2021-08-15'),
(203, 2, 'Grace', 'Black', '2022-02-20'),
(204, 4, 'Hank', 'Hill', '2023-09-01'),
(205, NULL, 'Iris', 'Vance', '2024-01-15');
INSERT INTO salaries (employee_id, salary, from_date, to_date) VALUES
(201, 120000.00, '2019-11-01', '9999-01-01'),
(202, 95000.00, '2021-08-15', '9999-01-01'),
(203, 95000.00, '2022-02-20', '9999-01-01'),
(204, 85000.00, '2023-09-01', '9999-01-01'),
(205, 60000.00, '2024-01-15', '9999-01-01');
INSERT INTO titles (employee_id, title, from_date) VALUES
(201, 'Director', '2019-11-01'),
(202, 'Senior Engineer', '2021-08-15'),
(203, 'Accountant', '2022-02-20'),
(204, 'Legal Counsel', '2023-09-01'),
(205, 'Intern', '2024-01-15');
