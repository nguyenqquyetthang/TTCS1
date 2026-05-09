"""
Dosing Repository — persist and retrieve live dose recommendations.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional
import logging

from db.connection import get_db

logger = logging.getLogger(__name__)


class DosingRepository:
    """Repository for dose recommendation persistence."""

    @staticmethod
    def save_recommendation(
        patient_id: str,
        drug_name: str,
        method: str,
        recommended_dose: float,
        interval_h: float,
        predicted_auc24: float,
        predicted_trough: float,
        target_auc: float,
        estimated_cl: Optional[float] = None,
        estimated_vd: Optional[float] = None,
        ci_lower95: Optional[float] = None,
        ci_upper95: Optional[float] = None,
        created_by: Optional[str] = None,
    ) -> Optional[str]:
        try:
            db = get_db()
            query = """
                INSERT INTO DosingRecommendations (
                    PatientId, DrugName, BayesianMethod, RecommendedDose,
                    DosingInterval, PredictedAUC24, PredictedTrough,
                    TargetAUCMIC, EstimatedCL, EstimatedVd,
                    CI_Lower95, CI_Upper95, CreatedBy
                )
                OUTPUT INSERTED.Id
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """
            rows = db.execute_query(query, (
                patient_id, drug_name, method, recommended_dose,
                interval_h, predicted_auc24, predicted_trough,
                target_auc, estimated_cl, estimated_vd,
                ci_lower95, ci_upper95, created_by,
            ))
            return str(rows[0]['Id']) if rows else None
        except Exception as e:
            logger.error(f"Error saving dosing recommendation: {str(e)}")
            return None

    @staticmethod
    def get_recommendation_history(patient_id: str, limit: int = 10) -> List[Dict[str, Any]]:
        try:
            db = get_db()
            query = f"""
                SELECT TOP ({int(limit)})
                    dr.Id,
                    dr.PatientId,
                    p.MRN,
                    p.FullName,
                    dr.DrugName,
                    dr.BayesianMethod,
                    dr.RecommendedDose,
                    dr.InfusionDuration,
                    dr.DosingInterval,
                    dr.PredictedAUC24,
                    dr.PredictedTrough,
                    dr.TargetAUCMIC,
                    dr.EstimatedCL,
                    dr.EstimatedVd,
                    dr.CI_Lower95,
                    dr.CI_Upper95,
                    dr.CreatedAt
                FROM DosingRecommendations dr
                INNER JOIN Patients p ON p.PatientId = dr.PatientId
                WHERE dr.PatientId = ?
                ORDER BY dr.CreatedAt DESC
            """
            return db.execute_query(query, (patient_id,))
        except Exception as e:
            logger.error(f"Error loading dosing history for {patient_id}: {str(e)}")
            return []

    @staticmethod
    def save_tdm_samples(patient_id: str, drug_name: str, observations: List[Any]) -> int:
        """Persist TDM samples from dosing request observations."""
        inserted = 0
        if not observations:
            return inserted

        try:
            conn = get_db().get_connection()
            cursor = conn.cursor()
            try:
                for obs in observations:
                    sample_type = str(getattr(obs, 'sample_type', 'random') or 'random').lower()
                    if sample_type not in {'trough', 'peak', 'midpoint', 'random'}:
                        sample_type = 'random'

                    cursor.execute(
                        """
                            INSERT INTO TDMSamples (
                                PatientId, DrugName, Concentration, SampledAt, SampleType
                            ) VALUES (?, ?, ?, DATEADD(HOUR, ?, GETUTCDATE()), ?)
                        """,
                        (
                            patient_id,
                            drug_name,
                            float(getattr(obs, 'concentration', 0.0)),
                            float(getattr(obs, 'time', 0.0)),
                            sample_type,
                        ),
                    )
                    inserted += 1

                conn.commit()
                return inserted
            except Exception:
                conn.rollback()
                raise
            finally:
                cursor.close()
        except Exception as e:
            logger.error(f"Error saving TDM samples for {patient_id}: {str(e)}")
            return 0