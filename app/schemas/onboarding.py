from __future__ import annotations

from enum import Enum
from typing import Literal

from pydantic import BaseModel, EmailStr, field_validator


class DegreeEnum(str, Enum):
    bachelor = "bachelor"
    master = "master"
    phd = "phd"


class CountryEnum(str, Enum):
    usa = "usa"
    uk = "uk"
    canada = "canada"
    australia = "australia"


class StudentOnboardingRequest(BaseModel):
    email: EmailStr
    full_name: str
    role: Literal["student"]

    citizenship: CountryEnum
    current_education: str
    target_degree: DegreeEnum
    target_country: CountryEnum

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()


class RecruiterOnboardingRequest(BaseModel):
    email: EmailStr
    full_name: str
    role: Literal["recruiter"]

    university_name: str
    job_title: str | None = None
    department: str | None = None
    work_email: EmailStr | None = None

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()

    @field_validator("work_email")
    @classmethod
    def normalize_work_email(cls, v: str | None) -> str | None:
        if v is None:
            return v
        return v.strip().lower()
