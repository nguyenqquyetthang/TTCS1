"""
Patient Repository — Fetch and mutate patient data from SQL Server.
"""

from typing import Optional, List, Dict, Any
from datetime import datetime, date
import logging

from db.connection import get_db

logger = logging.getLogger(__name__)


class PatientRepository:
    """Repository for patient data operations."""

    @staticmethod
    def _normalize_gender(value: Any) -> int:
        gender = str(value or '').strip().lower()
        if gender in {'1', 'male', 'm', 'nam'}:
            return 1
        if gender in {'2', 'female', 'f', 'nu', 'nữ'}:
            return 2
        return 0

    @staticmethod
    def _parse_date(value: Any) -> date:
        if isinstance(value, date):
            return value
        if isinstance(value, datetime):
            return value.date()
        if isinstance(value, str) and value.strip():
            return datetime.fromisoformat(value.strip()).date()
        raise ValueError('dateOfBirth is required')

    @staticmethod
    def _parse_float(value: Any, default: Optional[float] = None) -> Optional[float]:
        if value is None or value == '':
            return default
        try:
            return float(value)
        except (TypeError, ValueError):
            return default

    @staticmethod
    def _patient_query() -> str:
        return """
            SELECT
                p.PatientId,
                p.MRN,
                p.FullName,
                p.DateOfBirth,
                p.Gender,
                p.CreatedAt,
                p.UpdatedAt,
                DATEDIFF(YEAR, p.DateOfBirth, GETUTCDATE()) AS Age,
                weight.ObsValue AS Weight,
                weight.ObsUnit AS WeightUnit,
                height.ObsValue AS Height,
                height.ObsUnit AS HeightUnit,
                scr.ObsValue AS SerumCreatinine,
                scr.ObsUnit AS SerumCreatinineUnit,
                diag.Description AS Diagnosis
            FROM Patients p
            OUTER APPLY (
                SELECT TOP 1 ObsValue, ObsUnit
                FROM ClinicalObservations
                WHERE PatientId = p.PatientId AND ObsType = 'Weight'
                ORDER BY RecordedAt DESC, CreatedAt DESC
            ) weight
            OUTER APPLY (
                SELECT TOP 1 ObsValue, ObsUnit
                FROM ClinicalObservations
                WHERE PatientId = p.PatientId AND ObsType = 'Height'
                ORDER BY RecordedAt DESC, CreatedAt DESC
            ) height
            OUTER APPLY (
                SELECT TOP 1 ObsValue, ObsUnit
                FROM ClinicalObservations
                WHERE PatientId = p.PatientId AND ObsType = 'SerumCreatinine'
                ORDER BY RecordedAt DESC, CreatedAt DESC
            ) scr
            OUTER APPLY (
                SELECT TOP 1 Description
                FROM PatientComorbidities
                WHERE PatientId = p.PatientId AND IsActive = 1
                ORDER BY RecordedAt DESC
            ) diag
        """

    @staticmethod
    def _row_to_patient(row: Dict[str, Any]) -> Dict[str, Any]:
        return {
            'PatientId': row.get('PatientId'),
            'MRN': row.get('MRN'),
            'FullName': row.get('FullName'),
            'DateOfBirth': row.get('DateOfBirth'),
            'Gender': row.get('Gender'),
            'CreatedAt': row.get('CreatedAt'),
            'UpdatedAt': row.get('UpdatedAt'),
            'Age': row.get('Age'),
            'Weight': row.get('Weight'),
            'WeightUnit': row.get('WeightUnit'),
            'Height': row.get('Height'),
            'HeightUnit': row.get('HeightUnit'),
            'SerumCreatinine': row.get('SerumCreatinine'),
            'SerumCreatinineUnit': row.get('SerumCreatinineUnit'),
            'Diagnosis': row.get('Diagnosis'),
        }

    @staticmethod
    def _insert_observation(cursor, patient_id: str, obs_type: str, value: Any, unit: str) -> None:
        numeric_value = PatientRepository._parse_float(value)
        if numeric_value is None:
            return
        cursor.execute(
            """
                INSERT INTO ClinicalObservations (
                    PatientId, ObsType, ObsValue, ObsUnit, RecordedAt
                ) VALUES (?, ?, ?, ?, GETUTCDATE())
            """,
            (patient_id, obs_type, numeric_value, unit),
        )

    @staticmethod
    def _sync_diagnosis(cursor, patient_id: str, diagnosis: Any) -> None:
        cursor.execute(
            "UPDATE PatientComorbidities SET IsActive = 0 WHERE PatientId = ? AND IsActive = 1",
            (patient_id,),
        )

        description = str(diagnosis or '').strip()
        if not description:
            return

        cursor.execute(
            """
                INSERT INTO PatientComorbidities (
                    PatientId, Description, IsActive, RecordedAt
                ) VALUES (?, ?, 1, GETUTCDATE())
            """,
            (patient_id, description),
        )

    @staticmethod
    def get_patient_by_mrn(mrn: str) -> Optional[Dict[str, Any]]:
        try:
            db = get_db()
            query = PatientRepository._patient_query() + " WHERE p.MRN = ?"
            results = db.execute_query(query, (mrn,))
            if results:
                return PatientRepository._row_to_patient(results[0])
            return None
        except Exception as e:
            logger.error(f"Error fetching patient {mrn}: {str(e)}")
            return None

    @staticmethod
    def get_all_patients() -> List[Dict[str, Any]]:
        try:
            db = get_db()
            query = PatientRepository._patient_query() + " ORDER BY p.CreatedAt DESC, p.MRN"
            return [PatientRepository._row_to_patient(row) for row in db.execute_query(query)]
        except Exception as e:
            logger.error(f"Error fetching patients: {str(e)}")
            return []

    @staticmethod
    def get_all_test_patients() -> List[Dict[str, Any]]:
        return PatientRepository.get_all_patients()

    @staticmethod
    def create_patient(payload: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        try:
            mrn = str(payload.get('mrn') or payload.get('MRN') or '').strip()
            full_name = str(payload.get('fullName') or payload.get('FullName') or '').strip()
            if not mrn or not full_name:
                raise ValueError('mrn and fullName are required')

            dob = PatientRepository._parse_date(payload.get('dateOfBirth') or payload.get('DateOfBirth'))
            gender = PatientRepository._normalize_gender(payload.get('gender') or payload.get('Gender'))

            conn = get_db().get_connection()
            cursor = conn.cursor()
            try:
                cursor.execute(
                    """
                        INSERT INTO Patients (MRN, FullName, DateOfBirth, Gender, CreatedAt)
                        VALUES (?, ?, ?, ?, GETUTCDATE())
                    """,
                    (mrn, full_name, dob, gender),
                )

                cursor.execute("SELECT PatientId FROM Patients WHERE MRN = ?", (mrn,))
                row = cursor.fetchone()
                if row is None:
                    raise RuntimeError('Failed to create patient')

                patient_id = str(row[0])
                PatientRepository._insert_observation(cursor, patient_id, 'Weight', payload.get('weight') or payload.get('Weight'), 'kg')
                PatientRepository._insert_observation(cursor, patient_id, 'Height', payload.get('height') or payload.get('Height'), 'cm')
                PatientRepository._insert_observation(cursor, patient_id, 'SerumCreatinine', payload.get('serumCreatinine') or payload.get('SerumCreatinine'), 'mg/dL')
                PatientRepository._sync_diagnosis(cursor, patient_id, payload.get('diagnosis') or payload.get('Diagnosis'))

                conn.commit()
                return PatientRepository.get_patient_complete_profile(patient_id)
            except Exception:
                conn.rollback()
                raise
            finally:
                cursor.close()
        except Exception as e:
            logger.error(f"Error creating patient: {str(e)}")
            raise

    @staticmethod
    def update_patient(patient_id: str, payload: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        try:
            mrn = str(payload.get('mrn') or payload.get('MRN') or '').strip()
            full_name = str(payload.get('fullName') or payload.get('FullName') or '').strip()
            if not mrn or not full_name:
                raise ValueError('mrn and fullName are required')

            dob = PatientRepository._parse_date(payload.get('dateOfBirth') or payload.get('DateOfBirth'))
            gender = PatientRepository._normalize_gender(payload.get('gender') or payload.get('Gender'))

            conn = get_db().get_connection()
            cursor = conn.cursor()
            try:
                cursor.execute(
                    """
                        UPDATE Patients
                        SET MRN = ?, FullName = ?, DateOfBirth = ?, Gender = ?, UpdatedAt = GETUTCDATE()
                        WHERE PatientId = ?
                    """,
                    (mrn, full_name, dob, gender, patient_id),
                )

                if cursor.rowcount == 0:
                    conn.rollback()
                    return None

                PatientRepository._insert_observation(cursor, patient_id, 'Weight', payload.get('weight') or payload.get('Weight'), 'kg')
                PatientRepository._insert_observation(cursor, patient_id, 'Height', payload.get('height') or payload.get('Height'), 'cm')
                PatientRepository._insert_observation(cursor, patient_id, 'SerumCreatinine', payload.get('serumCreatinine') or payload.get('SerumCreatinine'), 'mg/dL')
                PatientRepository._sync_diagnosis(cursor, patient_id, payload.get('diagnosis') or payload.get('Diagnosis'))

                conn.commit()
                return PatientRepository.get_patient_complete_profile(patient_id)
            except Exception:
                conn.rollback()
                raise
            finally:
                cursor.close()
        except Exception as e:
            logger.error(f"Error updating patient {patient_id}: {str(e)}")
            raise

    @staticmethod
    def delete_patient(patient_id: str) -> bool:
        try:
            conn = get_db().get_connection()
            cursor = conn.cursor()
            try:
                cursor.execute(
                    """
                        DELETE sv
                        FROM ShapValues sv
                        INNER JOIN DosingRecommendations dr ON dr.Id = sv.RecommendationId
                        WHERE dr.PatientId = ?
                    """,
                    (patient_id,),
                )
                cursor.execute("DELETE FROM DosingRecommendations WHERE PatientId = ?", (patient_id,))
                cursor.execute("DELETE FROM TDMSamples WHERE PatientId = ?", (patient_id,))
                cursor.execute("DELETE FROM DrugAdministrations WHERE PatientId = ?", (patient_id,))
                cursor.execute("DELETE FROM PatientInfectionSites WHERE PatientId = ?", (patient_id,))
                cursor.execute("DELETE FROM PatientConcomitantDrugs WHERE PatientId = ?", (patient_id,))
                cursor.execute("DELETE FROM PatientComorbidities WHERE PatientId = ?", (patient_id,))
                cursor.execute("DELETE FROM ClinicalObservations WHERE PatientId = ?", (patient_id,))
                cursor.execute("DELETE FROM Patients WHERE PatientId = ?", (patient_id,))
                deleted = cursor.rowcount > 0
                conn.commit()
                return deleted
            except Exception:
                conn.rollback()
                raise
            finally:
                cursor.close()
        except Exception as e:
            logger.error(f"Error deleting patient {patient_id}: {str(e)}")
            raise
    
    @staticmethod
    def get_patient_observations(patient_id: str) -> Dict[str, float]:
        """
        Get clinical observations for a patient.
        Converts to dict format: {ObsType: ObsValue, ...}
        
        Args:
            patient_id: PatientId (UUID)
            
        Returns:
            Dict with observation types and values
        """
        try:
            db = get_db()
            query = """
                SELECT 
                    ObsType,
                    ObsValue
                FROM ClinicalObservations
                WHERE PatientId = ?
                ORDER BY RecordedAt DESC, CreatedAt DESC
            """
            
            results = db.execute_query(query, (patient_id,))
            
            # Convert to dict, taking most recent value for each type
            obs_dict = {}
            for row in results:
                obs_type = row['ObsType']
                if obs_type not in obs_dict:  # Take first (most recent)
                    obs_dict[obs_type] = row['ObsValue']
            
            return obs_dict
            
        except Exception as e:
            logger.error(f"Error fetching observations for patient {patient_id}: {str(e)}")
            return {}
    
    @staticmethod
    def get_patient_comorbidities(patient_id: str) -> List[str]:
        """
        Get comorbidities (diseases) for a patient.
        
        Args:
            patient_id: PatientId (UUID)
            
        Returns:
            List of comorbidity descriptions
        """
        try:
            db = get_db()
            query = """
                SELECT 
                    Description
                FROM PatientComorbidities
                WHERE PatientId = ? AND IsActive = 1
                ORDER BY RecordedAt DESC
            """
            
            results = db.execute_query(query, (patient_id,))
            return [row['Description'] for row in results]
            
        except Exception as e:
            logger.error(f"Error fetching comorbidities for patient {patient_id}: {str(e)}")
            return []
    
    @staticmethod
    def get_patient_complete_profile(patient_id: str) -> Optional[Dict[str, Any]]:
        """
        Get complete patient profile: demographics + observations + comorbidities.
        
        Args:
            patient_id: PatientId (UUID)
            
        Returns:
            Complete patient dict or None
        """
        try:
            db = get_db()
            
            # Get patient demographics
            query = PatientRepository._patient_query() + " WHERE p.PatientId = ?"
            
            results = db.execute_query(query, (patient_id,))
            if not results:
                return None
            
            patient = results[0]
            
            # Get observations
            patient['observations'] = PatientRepository.get_patient_observations(patient_id)
            
            # Get comorbidities
            patient['comorbidities'] = PatientRepository.get_patient_comorbidities(patient_id)
            
            return patient
            
        except Exception as e:
            logger.error(f"Error fetching complete profile for patient {patient_id}: {str(e)}")
            return None
    
    @staticmethod
    def convert_to_pk_model(patient: Dict[str, Any]) -> Dict[str, Any]:
        """
        Convert patient database record to PK model format for API.
        
        Args:
            patient: Patient dict from database
            
        Returns:
            PK model dict with required fields
        """
        observations = patient.get('observations', {})
        
        # Map observation types to PK model fields
        return {
            'patient_id': str(patient.get('PatientId', '')),
            'mrn': patient.get('MRN', ''),
            'name': patient.get('FullName', ''),
            'age': int(patient.get('Age', 0)),
            'gender': 'male' if patient.get('Gender') == 1 else 'female',
            'weight': float(observations.get('Weight', 70.0)),
            'height': float(observations.get('Height', 170.0)),
            'serum_creatinine': float(observations.get('SerumCreatinine', 1.0)),
            'creatinine_clearance': float(observations.get('CrCL', 80.0)),
            'egfr': float(observations.get('eGFR', 85.0)),
            'albumin': float(observations.get('Albumin', 4.0)),
            'is_icu': patient.get('comorbidities', []) and 'ICU' in str(patient.get('comorbidities', [])),
            'comorbidities': patient.get('comorbidities', []),
        }
