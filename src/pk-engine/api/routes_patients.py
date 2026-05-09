"""
PK Engine API Routes — Patient Data from Database.
"""

from fastapi import APIRouter, HTTPException
from typing import List, Dict, Any
import logging

from db.patient_repository import PatientRepository

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/patients", tags=["Patients"])

# ════════════════════════════════════════════════════════════════════

@router.get("/", response_model=List[Dict[str, Any]])
async def list_test_patients():
    """
    Get all patients from database.
    
    Returns:
        List of patients with basic info (MRN, name, age, gender)
    """
    try:
        patients = PatientRepository.get_all_patients()
        if not patients:
            raise HTTPException(status_code=404, detail="No patients found in database")
        return patients
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error listing patients: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/", response_model=Dict[str, Any], status_code=201)
async def create_patient(payload: Dict[str, Any]):
    """Create a patient and seed live demographics/observations."""
    try:
        patient = PatientRepository.create_patient(payload)
        if not patient:
            raise HTTPException(status_code=400, detail="Could not create patient")
        return patient
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error creating patient: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{patient_id}", response_model=Dict[str, Any])
async def get_patient(patient_id: str):
    """
    Get complete patient profile by PatientId.
    
    Args:
        patient_id: Patient UUID from database
        
    Returns:
        Complete patient profile with demographics, observations, comorbidities
    """
    try:
        patient = PatientRepository.get_patient_complete_profile(patient_id)
        if not patient:
            raise HTTPException(status_code=404, detail=f"Patient {patient_id} not found")
        return patient
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting patient {patient_id}: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/{patient_id}", response_model=Dict[str, Any])
async def update_patient(patient_id: str, payload: Dict[str, Any]):
    """Update a patient and append fresh live observations."""
    try:
        patient = PatientRepository.update_patient(patient_id, payload)
        if not patient:
            raise HTTPException(status_code=404, detail=f"Patient {patient_id} not found")
        return patient
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error updating patient {patient_id}: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/{patient_id}", status_code=204)
async def delete_patient(patient_id: str):
    """Delete a patient and its related live data."""
    try:
        deleted = PatientRepository.delete_patient(patient_id)
        if not deleted:
            raise HTTPException(status_code=404, detail=f"Patient {patient_id} not found")
        return None
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error deleting patient {patient_id}: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/by-mrn/{mrn}", response_model=Dict[str, Any])
async def get_patient_by_mrn(mrn: str):
    """
    Get patient by Medical Record Number (MRN).
    
    Args:
        mrn: Patient MRN (e.g., 'TEST001')
        
    Returns:
        Patient data
    """
    try:
        patient_basic = PatientRepository.get_patient_by_mrn(mrn)
        if not patient_basic:
            raise HTTPException(status_code=404, detail=f"Patient {mrn} not found")
        
        # Get complete profile using PatientId
        patient_id = patient_basic.get('PatientId')
        patient = PatientRepository.get_patient_complete_profile(patient_id)
        return patient or patient_basic
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting patient {mrn}: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{patient_id}/observations", response_model=Dict[str, float])
async def get_observations(patient_id: str):
    """
    Get clinical observations for a patient.
    
    Args:
        patient_id: Patient UUID
        
    Returns:
        Dict of observation types and values
    """
    try:
        observations = PatientRepository.get_patient_observations(patient_id)
        if not observations:
            raise HTTPException(status_code=404, detail=f"No observations found for patient {patient_id}")
        return observations
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting observations: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{patient_id}/comorbidities", response_model=List[str])
async def get_comorbidities(patient_id: str):
    """
    Get comorbidities (diseases) for a patient.
    
    Args:
        patient_id: Patient UUID
        
    Returns:
        List of comorbidity descriptions
    """
    try:
        comorbidities = PatientRepository.get_patient_comorbidities(patient_id)
        return comorbidities
    except Exception as e:
        logger.error(f"Error getting comorbidities: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/pk-model/{patient_id}", response_model=Dict[str, Any])
async def convert_to_pk_model(patient_id: str):
    """
    Convert patient data to PK model format for Bayesian estimation.
    
    Args:
        patient_id: Patient UUID
        
    Returns:
        Patient data in PK model format
    """
    try:
        patient = PatientRepository.get_patient_complete_profile(patient_id)
        if not patient:
            raise HTTPException(status_code=404, detail=f"Patient {patient_id} not found")
        
        pk_model = PatientRepository.convert_to_pk_model(patient)
        return pk_model
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error converting to PK model: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))
