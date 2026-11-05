INSERT INTO departments (department_id, name) VALUES (1, 'Engineering'), (2, 'Finance'), (3, 'Marketing');
INSERT INTO employees (employee_id, department_id, first_name, last_name, hire_date) VALUES
(101, 1, 'Alice', 'Smith', '2021-03-15'),
(102, 1, 'Bob', 'Jones', '2022-06-01'),
(103, 2, 'Carol', 'Davis', '2020-01-10'),
(104, 3, 'David', 'Miller', '2023-04-20');
INSERT INTO salaries (employee_id, salary, from_date, to_date) VALUES
(101, 95000.00, '2021-03-15', '9999-01-01'),
(102, 82000.00, '2022-06-01', '9999-01-01'),
(103, 88000.00, '2020-01-10', '9999-01-01'),
(104, 72000.00, '2023-04-20', '9999-01-01');
INSERT INTO titles (employee_id, title, from_date) VALUES
(101, 'Senior Engineer', '2021-03-15'),
(102, 'Software Engineer', '2022-06-01'),
(103, 'Financial Analyst', '2020-01-10'),
(104, 'Marketing Specialist', '2023-04-20');
