CREATE TABLE food_delivery_primary (
  id INT PRIMARY KEY,
  name VARCHAR(64) NOT NULL,
  created_at DATE NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE food_delivery_categories (
  category_id INT PRIMARY KEY,
  category_name VARCHAR(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE food_delivery_records (
  record_id INT PRIMARY KEY,
  primary_id INT NOT NULL,
  category_id INT NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  record_date DATE NOT NULL,
  status VARCHAR(32) NOT NULL,
  CONSTRAINT fk_food_delivery_prim FOREIGN KEY (primary_id) REFERENCES food_delivery_primary(id),
  CONSTRAINT fk_food_delivery_cat FOREIGN KEY (category_id) REFERENCES food_delivery_categories(category_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE food_delivery_audit (
  audit_id INT PRIMARY KEY,
  record_id INT NOT NULL,
  notes VARCHAR(255) NOT NULL,
  action_date DATE NOT NULL,
  CONSTRAINT fk_food_delivery_rec FOREIGN KEY (record_id) REFERENCES food_delivery_records(record_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
