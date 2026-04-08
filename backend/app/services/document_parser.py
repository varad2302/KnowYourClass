import io
from fastapi import UploadFile

def extract_text(file: UploadFile) -> str:
    """Read upload file and extract plain text based on extension."""
    filename = file.filename.lower()
    content = file.file.read()
    file.file.seek(0)

    try:
        if filename.endswith(".txt"):
            return content.decode("utf-8")
        elif filename.endswith(".pdf"):
            import pdfplumber
            with pdfplumber.open(io.BytesIO(content)) as pdf:
                text = []
                for page in pdf.pages:
                    extracted = page.extract_text()
                    if extracted:
                        text.append(extracted)
                return "\n".join(text)
        elif filename.endswith(".docx"):
            import docx
            doc = docx.Document(io.BytesIO(content))
            return "\n".join([para.text for para in doc.paragraphs])
        elif filename.endswith(".pptx"):
            from pptx import Presentation
            prs = Presentation(io.BytesIO(content))
            text = []
            for slide in prs.slides:
                for shape in slide.shapes:
                    if hasattr(shape, "text"):
                        text.append(shape.text)
            return "\n".join(text)
        else:
            raise ValueError(f"Unsupported file type: {filename}")
    except Exception as e:
        raise ValueError(f"Failed to parse {filename}: {str(e)}")
