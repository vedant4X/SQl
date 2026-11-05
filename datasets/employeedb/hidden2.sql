INSERT INTO departments (department_id, name) VALUES (1, 'Engineering'), (2, 'Finance');
INSERT INTO employees (employee_id, department_id, first_name, last_name, hire_date) VALUES
(301, 1, 'Jack', 'Frost', '2020-05-10'),
(302, 1, 'Jill', 'Stein', '2020-05-10');
INSERT INTO salaries (employee_id, salary, from_date, to_date) VALUES
(301, 100000.00, '2020-05-10', '9999-01-01'),
(302, 100000.00, '2020-05-10', '9999-01-01');
INSERT INTO titles (employee_id, title, from_date) VALUES
(301, 'Lead Architect', '2020-05-10'),
(302, 'Lead Architect', '2020-05-10');
