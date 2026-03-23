from __future__ import annotations

from pydantic import BaseModel

from app.schemas.onboarding import CountryEnum, DegreeEnum


class StudentProfileResponse(BaseModel):
    citizenship: CountryEnum | None
    current_education: str | None
    target_degree: DegreeEnum | None
    target_country: CountryEnum | None

    model_config = {"from_attributes": True}


class RecruiterProfileResponse(BaseModel):
    university_name: str
    job_title: str | None
    department: str | None
    work_email: str | None

    model_config = {"from_attributes": True}
