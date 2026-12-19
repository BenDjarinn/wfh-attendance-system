CREATE TABLE `employee_nip_sequences` (
  `id` INTEGER NOT NULL,
  `last_value` INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Reserve any existing EMP + 9 digit identifiers, including case variants under
-- the case-insensitive unique collation. Never update historical employee rows.
INSERT INTO `employee_nip_sequences` (`id`, `last_value`)
SELECT 1, COALESCE(MAX(CAST(SUBSTRING(`nip`, 4) AS UNSIGNED)), 0)
FROM `employees`
WHERE CHAR_LENGTH(`nip`) = 12 AND `nip` REGEXP '^EMP[0-9]{9}$';
