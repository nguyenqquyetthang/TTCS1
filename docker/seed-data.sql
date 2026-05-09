-- ══════════════════════════════════════════════════════════════════
-- MIPD Sample Data — Dữ liệu test
-- ══════════════════════════════════════════════════════════════════

USE MIPD;
GO

-- Xóa dữ liệu cũ (optional)
DELETE FROM ClinicalObservations WHERE PatientId IN (
    SELECT PatientId FROM Patients WHERE MRN LIKE 'TEST%'
);
DELETE FROM PatientComorbidities WHERE PatientId IN (
    SELECT PatientId FROM Patients WHERE MRN LIKE 'TEST%'
);
DELETE FROM Patients WHERE MRN LIKE 'TEST%';
DELETE FROM Users WHERE Email LIKE 'test%@%';
GO

-- ────────────────────────────────────────────────────────────────
-- 1. Tạo Users (Admin + Physician)
-- ────────────────────────────────────────────────────────────────

DECLARE @AdminId UNIQUEIDENTIFIER = NEWID();
DECLARE @PhysicianId UNIQUEIDENTIFIER = NEWID();

INSERT INTO Users (UserId, Email, PasswordHash, FullName, Role, IsActive)
VALUES
    (@AdminId, 'admin@mipd.vn', 
     '$2a$11$Qh/3NYYU2PFy6FJuGE.sOOJg0Vb3Sp7YoXNkJuPTMrJCJJG0fW0k2', -- 'Admin@123'
     'Nguyễn Văn A', 'Admin', 1),
    (@PhysicianId, 'physician@mipd.vn',
     '$2a$11$Qh/3NYYU2PFy6FJuGE.sOOJg0Vb3Sp7YoXNkJuPTMrJCJJG0fW0k2', -- 'Admin@123'
     'Trần Thị B', 'Physician', 1);
GO

-- ────────────────────────────────────────────────────────────────
-- 2. Tạo Patients (3 bệnh nhân test)
-- ────────────────────────────────────────────────────────────────

DECLARE @PhysicianId UNIQUEIDENTIFIER = (SELECT UserId FROM Users WHERE Email = 'physician@mipd.vn');

-- Patient 1: Nam, 55 tuổi
DECLARE @PatientId1 UNIQUEIDENTIFIER = NEWID();
INSERT INTO Patients (PatientId, MRN, FullName, DateOfBirth, Gender, CreatedBy)
VALUES (@PatientId1, 'TEST001', 'Bệnh nhân Test 1', '1969-06-15', 1, @PhysicianId);

-- Patient 2: Nữ, 42 tuổi
DECLARE @PatientId2 UNIQUEIDENTIFIER = NEWID();
INSERT INTO Patients (PatientId, MRN, FullName, DateOfBirth, Gender, CreatedBy)
VALUES (@PatientId2, 'TEST002', 'Bệnh nhân Test 2', '1983-11-22', 2, @PhysicianId);

-- Patient 3: Nam, 67 tuổi
DECLARE @PatientId3 UNIQUEIDENTIFIER = NEWID();
INSERT INTO Patients (PatientId, MRN, FullName, DateOfBirth, Gender, CreatedBy)
VALUES (@PatientId3, 'TEST003', 'Bệnh nhân Test 3', '1958-03-10', 1, @PhysicianId);

GO

-- ────────────────────────────────────────────────────────────────
-- 3. Lấy PatientIds vừa tạo và insert ClinicalObservations
-- ────────────────────────────────────────────────────────────────

DECLARE @PatientId1 UNIQUEIDENTIFIER = (SELECT PatientId FROM Patients WHERE MRN = 'TEST001');
DECLARE @PatientId2 UNIQUEIDENTIFIER = (SELECT PatientId FROM Patients WHERE MRN = 'TEST002');
DECLARE @PatientId3 UNIQUEIDENTIFIER = (SELECT PatientId FROM Patients WHERE MRN = 'TEST003');
DECLARE @Now DATETIME2 = GETUTCDATE();

-- Patient 1 (55 tuổi, nam, 70kg) — Thận bình thường
INSERT INTO ClinicalObservations (PatientId, ObsType, ObsValue, ObsUnit, RecordedAt)
VALUES
    (@PatientId1, 'Weight', 70.0, 'kg', @Now),
    (@PatientId1, 'Height', 170, 'cm', @Now),
    (@PatientId1, 'BMI', 24.2, 'kg/m2', @Now),
    (@PatientId1, 'SerumCreatinine', 1.2, 'mg/dL', @Now),
    (@PatientId1, 'CrCL', 65, 'mL/min', @Now),
    (@PatientId1, 'eGFR', 68, 'mL/min/1.73m2', @Now),
    (@PatientId1, 'Albumin', 4.0, 'g/dL', @Now),
    (@PatientId1, 'HeartRate', 75, 'bpm', @Now),
    (@PatientId1, 'SystolicBP', 130, 'mmHg', @Now),
    (@PatientId1, 'DiastolicBP', 85, 'mmHg', @Now),
    (@PatientId1, 'MAP_mmHg', 100, 'mmHg', @Now),
    (@PatientId1, 'WBC', 7.5, 'K/uL', @Now),
    (@PatientId1, 'CRP', 5.2, 'mg/L', @Now),
    (@PatientId1, 'SOFA_Score', 0, 'score', @Now);

-- Patient 2 (42 tuổi, nữ, 60kg) — Suy thận nhẹ (CrCL 45)
INSERT INTO ClinicalObservations (PatientId, ObsType, ObsValue, ObsUnit, RecordedAt)
VALUES
    (@PatientId2, 'Weight', 60.0, 'kg', @Now),
    (@PatientId2, 'Height', 162, 'cm', @Now),
    (@PatientId2, 'BMI', 22.9, 'kg/m2', @Now),
    (@PatientId2, 'SerumCreatinine', 1.8, 'mg/dL', @Now),
    (@PatientId2, 'CrCL', 45, 'mL/min', @Now),
    (@PatientId2, 'eGFR', 48, 'mL/min/1.73m2', @Now),
    (@PatientId2, 'Albumin', 3.5, 'g/dL', @Now),
    (@PatientId2, 'HeartRate', 82, 'bpm', @Now),
    (@PatientId2, 'SystolicBP', 125, 'mmHg', @Now),
    (@PatientId2, 'DiastolicBP', 80, 'mmHg', @Now),
    (@PatientId2, 'MAP_mmHg', 95, 'mmHg', @Now),
    (@PatientId2, 'WBC', 8.2, 'K/uL', @Now),
    (@PatientId2, 'CRP', 12.5, 'mg/L', @Now),
    (@PatientId2, 'SOFA_Score', 1, 'score', @Now);

-- Patient 3 (67 tuổi, nam, 75kg) — Suy thận nặng (CrCL 25)
INSERT INTO ClinicalObservations (PatientId, ObsType, ObsValue, ObsUnit, RecordedAt)
VALUES
    (@PatientId3, 'Weight', 75.0, 'kg', @Now),
    (@PatientId3, 'Height', 172, 'cm', @Now),
    (@PatientId3, 'BMI', 25.3, 'kg/m2', @Now),
    (@PatientId3, 'SerumCreatinine', 3.5, 'mg/dL', @Now),
    (@PatientId3, 'CrCL', 25, 'mL/min', @Now),
    (@PatientId3, 'eGFR', 18, 'mL/min/1.73m2', @Now),
    (@PatientId3, 'Albumin', 3.2, 'g/dL', @Now),
    (@PatientId3, 'HeartRate', 88, 'bpm', @Now),
    (@PatientId3, 'SystolicBP', 142, 'mmHg', @Now),
    (@PatientId3, 'DiastolicBP', 88, 'mmHg', @Now),
    (@PatientId3, 'MAP_mmHg', 106, 'mmHg', @Now),
    (@PatientId3, 'WBC', 9.5, 'K/uL', @Now),
    (@PatientId3, 'CRP', 18.0, 'mg/L', @Now),
    (@PatientId3, 'SOFA_Score', 2, 'score', @Now);

GO

-- ────────────────────────────────────────────────────────────────
-- 4. Thêm Comorbidities
-- ────────────────────────────────────────────────────────────────

DECLARE @PatientId1 UNIQUEIDENTIFIER = (SELECT PatientId FROM Patients WHERE MRN = 'TEST001');
DECLARE @PatientId2 UNIQUEIDENTIFIER = (SELECT PatientId FROM Patients WHERE MRN = 'TEST002');
DECLARE @PatientId3 UNIQUEIDENTIFIER = (SELECT PatientId FROM Patients WHERE MRN = 'TEST003');

-- Patient 1: Tiểu đường, Tăng huyết áp
INSERT INTO PatientComorbidities (PatientId, ICD10Code, Description, IsActive)
VALUES
    (@PatientId1, 'E11', 'Tiểu đường type 2', 1),
    (@PatientId1, 'I10', 'Tăng huyết áp', 1);

-- Patient 2: Nhiễm khuẩn, Suy thận
INSERT INTO PatientComorbidities (PatientId, ICD10Code, Description, IsActive)
VALUES
    (@PatientId2, 'N18.3', 'Suy thận CKD stage 3b', 1),
    (@PatientId2, 'J18.9', 'Viêm phổi', 1);

-- Patient 3: Suy thận nặng, ICU
INSERT INTO PatientComorbidities (PatientId, ICD10Code, Description, IsActive)
VALUES
    (@PatientId3, 'N18.4', 'Suy thận CKD stage 4', 1),
    (@PatientId3, 'A41.9', 'Phản ứng nhiễm khuẩn huyết', 1);

GO

-- ────────────────────────────────────────────────────────────────
-- Verify: In ra dữ liệu vừa insert
-- ────────────────────────────────────────────────────────────────

SELECT 'Patients:' AS [Result];
SELECT PatientId, MRN, FullName, DateOfBirth, Gender FROM Patients WHERE MRN LIKE 'TEST%';

SELECT 'ClinicalObservations (Patient 1):' AS [Result];
SELECT PatientId, ObsType, ObsValue, ObsUnit FROM ClinicalObservations 
WHERE PatientId = (SELECT PatientId FROM Patients WHERE MRN = 'TEST001')
ORDER BY ObsType;

SELECT 'Comorbidities:' AS [Result];
SELECT p.MRN, pc.Description FROM PatientComorbidities pc
JOIN Patients p ON pc.PatientId = p.PatientId
WHERE p.MRN LIKE 'TEST%'
ORDER BY p.MRN;
