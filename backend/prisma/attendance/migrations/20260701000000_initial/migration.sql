CREATE TABLE `attendances` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `employee_id` INTEGER NOT NULL,
    `attendance_date` DATE NOT NULL,
    `submitted_at` DATETIME(3) NOT NULL,
    `photo_key` VARCHAR(191) NOT NULL,
    `photo_type` VARCHAR(100) NOT NULL,

    UNIQUE INDEX `attendances_photo_key_key` (`photo_key`),
    UNIQUE INDEX `attendances_employee_id_attendance_date_key` (`employee_id`, `attendance_date`),
    INDEX `attendances_attendance_date_id_idx` (`attendance_date`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
