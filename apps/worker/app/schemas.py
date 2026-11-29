from typing import Literal, Optional
from pydantic import BaseModel, Field


# =============================================================================
# API Request / Response Payloads
# =============================================================================

class IngestRequest(BaseModel):
    material_id: str
    user_id: str
    source_type: Literal["PDF", "EBOOK", "PAPER", "URL", "MARKDOWN"]
    domain: Literal["SOFTWARE_AI", "FOREIGN_LANG", "CREATIVE_DIR"] = "SOFTWARE_AI"
    minio_object_key: Optional[str] = None
    source_url: Optional[str] = None
    original_language: str = "en"


class KnowledgeSearchRequest(BaseModel):
    user_id: str
    query: str
    top_k: int = Field(default=6, ge=1, le=20)
    domain: Optional[Literal["SOFTWARE_AI", "FOREIGN_LANG", "CREATIVE_DIR"]] = None


class GenerateSyllabusRequest(BaseModel):
    user_id: str
    material_ids: list[str] = Field(default_factory=list)
    domain: Literal["SOFTWARE_AI", "FOREIGN_LANG", "CREATIVE_DIR"]
    target_level: Literal["FOUNDATION", "INTERMEDIATE", "ADVANCED", "PRINCIPAL"] = "INTERMEDIATE"
    focus_topic: Optional[str] = None
    task_count: int = Field(default=3, ge=1, le=6)


class GradeSubmissionRequest(BaseModel):
    submission_id: str


class PredictSkillsRequest(BaseModel):
    user_id: Optional[str] = None
    inject_top_n: int = Field(default=3, ge=0, le=10)


class SuggestMaterialsRequest(BaseModel):
    user_id: str
    topic: str = Field(min_length=2, max_length=200)
    domain: Optional[Literal["SOFTWARE_AI", "FOREIGN_LANG", "CREATIVE_DIR"]] = None
    target_level: Literal["FOUNDATION", "INTERMEDIATE", "ADVANCED", "PRINCIPAL"] = "INTERMEDIATE"


# =============================================================================
# Gemini Structured Output Schemas
# =============================================================================

class GlossaryItem(BaseModel):
    term: str = Field(description="Original technical/domain term.")
    indonesian_translation: str = Field(description="Natural technical Indonesian term or rendering.")
    definition: str = Field(description="Concise explanation in natural technical Indonesian.")


class IndonesianSynthesisOutput(BaseModel):
    translated_title: str = Field(description="Natural Indonesian title preserving precision.")
    executive_summary_md: str = Field(
        description="Comprehensive, well-structured Markdown summary in natural technical Indonesian."
    )
    key_concepts: list[str] = Field(description="Core concepts distilled in Indonesian.")
    mental_models: list[str] = Field(description="Transferable mental models & architectural principles.")
    glossary: list[GlossaryItem] = Field(description="Bilingual technical glossary.")
    practical_takeaways: list[str] = Field(description="Actionable takeaways for immediate application.")


class SyllabusModuleItem(BaseModel):
    module_number: int
    title: str
    objectives: list[str]
    key_deliverable: str


class AcceptanceCriterionItem(BaseModel):
    id: str
    criterion: str
    weight: int = Field(ge=5, le=100)
    verification_method: str


class RubricDimension(BaseModel):
    name: str
    max_points: int
    description: str


class GradingRubricSchema(BaseModel):
    passing_score: int = 80
    dimensions: list[RubricDimension]


class GeneratedTaskBrief(BaseModel):
    title: str
    task_type: Literal["CODING_GITHUB", "ESSAY_TRANSLATION", "CREATIVE_BRIEF", "CAPSTONE"]
    difficulty: Literal["FOUNDATION", "INTERMEDIATE", "ADVANCED", "PRINCIPAL"]
    estimated_minutes: int = Field(ge=30, le=480)
    problem_statement: str
    real_world_context: str
    technical_constraints: list[str]
    acceptance_criteria: list[AcceptanceCriterionItem]
    grading_rubric: GradingRubricSchema


class GeneratedSyllabusOutput(BaseModel):
    title: str
    description: str
    modules: list[SyllabusModuleItem]
    tasks: list[GeneratedTaskBrief]


class RubricBreakdownItem(BaseModel):
    dimension: str
    awarded_points: int
    max_points: int
    comment: str


class RevisionStepItem(BaseModel):
    priority: Literal["P0", "P1", "P2"]
    step: str
    file_or_section: str


class PortfolioCaseStudyDraft(BaseModel):
    subtitle: str
    summary_markdown: str
    architecture_notes: str
    tech_stack: list[str]
    problem_solved: str
    key_metrics: list[str]
    mentor_quote: str


class GradingResultOutput(BaseModel):
    score: int = Field(ge=0, le=100)
    passed: bool
    summary: str
    strengths: list[str]
    flaws: list[str]
    security_and_optimization_tips: list[str]
    rubric_breakdown: list[RubricBreakdownItem]
    revision_steps: list[RevisionStepItem]
    portfolio_draft: Optional[PortfolioCaseStudyDraft] = None


class RadarSignalRef(BaseModel):
    source: Literal["arXiv", "GitHub", "Industry"]
    title: str
    url: str


class SkillForecastItem(BaseModel):
    horizon: Literal["YEARS_1_2", "YEARS_3_4", "YEARS_5_PLUS"]
    quadrant: Literal["HIGH_LEVERAGE", "COMMODITIZED", "HUMAN_MOAT"]
    skill_name: str
    domain: Literal["SOFTWARE_AI", "FOREIGN_LANG", "CREATIVE_DIR"]
    rationale: str
    confidence_score: float = Field(ge=0.0, le=1.0)
    signal_sources: list[RadarSignalRef]


class SkillRadarOutput(BaseModel):
    executive_brief: str
    forecasts: list[SkillForecastItem]


class SuggestedResourceItem(BaseModel):
    title: str = Field(description="Judul materi atau dokumentasi yang direkomendasikan.")
    url: str = Field(description="URL sumber belajar yang valid (dokumentasi resmi, artikel, arXiv, atau repo GitHub).")
    resource_type: Literal["DOCS", "ARTICLE", "GITHUB_REPO", "PAPER"]
    difficulty: Literal["FOUNDATION", "INTERMEDIATE", "ADVANCED"]
    why_recommended: str = Field(description="Alasan singkat dalam Bahasa Indonesia kenapa materi ini wajib dipelajari.")
    can_auto_ingest: bool = Field(
        default=True,
        description="True jika halaman artikel/dokumentasi/paper dapat diekstrak langsung oleh worker URL ingestor."
    )


class SuggestedRoadmapOutput(BaseModel):
    topic_name: str
    recommended_domain: Literal["SOFTWARE_AI", "FOREIGN_LANG", "CREATIVE_DIR"]
    topic_summary: str = Field(description="Penjelasan ringkas Bahasa Indonesia mengenai kegunaan teknologi ini di industri.")
    learning_steps: list[str] = Field(description="3-5 langkah belajar urut dari fondasi hingga siap membangun proyek.")
    recommended_resources: list[SuggestedResourceItem]
    capstone_project_idea: str = Field(
        description="Ide proyek nyata siap portofolio sebagai output akhir setelah mempelajari topik ini."
    )
