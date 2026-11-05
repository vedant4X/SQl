CREATE TABLE departments (
  department_id INT PRIMARY KEY,
  name VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE professors (
  professor_id INT PRIMARY KEY,
  department_id INT,
  name VARCHAR(64) NOT NULL,
  CONSTRAINT fk_prof_dept FOREIGN KEY (department_id) REFERENCES departments(department_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE courses (
  course_id INT PRIMARY KEY,
  professor_id INT,
  title VARCHAR(128) NOT NULL,
  credits INT NOT NULL,
  CONSTRAINT fk_course_prof FOREIGN KEY (professor_id) REFERENCES professors(professor_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE students (
  student_id INT PRIMARY KEY,
  name VARCHAR(64) NOT NULL,
  enrollment_year INT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE enrollments (
  student_id INT NOT NULL,
  course_id INT NOT NULL,
  grade VARCHAR(4),
  PRIMARY KEY (student_id, course_id),
  CONSTRAINT fk_enr_stud FOREIGN KEY (student_id) REFERENCES students(student_id),
  CONSTRAINT fk_enr_course FOREIGN KEY (course_id) REFERENCES courses(course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
