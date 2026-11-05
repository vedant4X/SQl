INSERT INTO departments (department_id, name) VALUES (1, 'Computer Science'), (3, 'Physics');
INSERT INTO professors (professor_id, department_id, name) VALUES
(13, 1, 'Dr. Donald Knuth'),
(14, 3, 'Dr. Richard Feynman');
INSERT INTO courses (course_id, professor_id, title, credits) VALUES
(103, 13, 'Compilers', 4),
(301, 14, 'Quantum Mechanics', 4);
INSERT INTO students (student_id, name, enrollment_year) VALUES
(1004, 'Linus Torvalds', 2021),
(1005, 'Marie Curie', 2021);
INSERT INTO enrollments (student_id, course_id, grade) VALUES
(1004, 103, 'A'),
(1005, 301, 'A');
