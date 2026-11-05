INSERT INTO departments (department_id, name) VALUES (1, 'Computer Science'), (2, 'Mathematics');
INSERT INTO professors (professor_id, department_id, name) VALUES
(11, 1, 'Dr. Alan Turing'),
(12, 2, 'Dr. Emmy Noether');
INSERT INTO courses (course_id, professor_id, title, credits) VALUES
(101, 11, 'Databases & SQL', 4),
(102, 11, 'Algorithms', 4),
(201, 12, 'Linear Algebra', 3);
INSERT INTO students (student_id, name, enrollment_year) VALUES
(1001, 'Ada Lovelace', 2022),
(1002, 'Grace Hopper', 2022),
(1003, 'Claude Shannon', 2023);
INSERT INTO enrollments (student_id, course_id, grade) VALUES
(1001, 101, 'A'),
(1001, 102, 'A'),
(1002, 101, 'B'),
(1003, 201, 'A');
