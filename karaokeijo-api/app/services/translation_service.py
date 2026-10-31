import asyncio
import html
import logging
from typing import Any, Dict, List, Optional, Tuple

import httpx
from sqlalchemy.orm import Session

from app.models.models import QuizQuestion

logger = logging.getLogger("karaokeijo.translation")

# Catálogo completo das categorias da Open Trivia DB (OpenTDB)
# mapeadas para títulos amigáveis em Português conforme a interface do usuário.
OPENTDB_CATEGORIES: List[Dict[str, str]] = [
    {"id": "any", "name_en": "Any Category", "name_pt": "Qualquer Categoria (Aleatório)"},
    {"id": "9", "name_en": "General Knowledge", "name_pt": "Conhecimentos Gerais"},
    {"id": "10", "name_en": "Entertainment: Books", "name_pt": "Entretenimento: Livros"},
    {"id": "11", "name_en": "Entertainment: Film", "name_pt": "Entretenimento: Filmes & Cinema"},
    {"id": "12", "name_en": "Entertainment: Music", "name_pt": "Entretenimento: Música (Padrão)"},
    {"id": "13", "name_en": "Entertainment: Musicals & Theatres", "name_pt": "Entretenimento: Musicais & Teatro"},
    {"id": "14", "name_en": "Entertainment: Television", "name_pt": "Entretenimento: Televisão & Séries"},
    {"id": "15", "name_en": "Entertainment: Video Games", "name_pt": "Entretenimento: Videogames & Jogos"},
    {"id": "16", "name_en": "Entertainment: Board Games", "name_pt": "Entretenimento: Jogos de Tabuleiro"},
    {"id": "17", "name_en": "Science & Nature", "name_pt": "Ciência & Natureza"},
    {"id": "18", "name_en": "Science: Computers", "name_pt": "Ciência: Computadores & Tecnologia"},
    {"id": "19", "name_en": "Science: Mathematics", "name_pt": "Ciência: Matemática"},
    {"id": "20", "name_en": "Mythology", "name_pt": "Mitologia"},
    {"id": "21", "name_en": "Sports", "name_pt": "Esportes"},
    {"id": "22", "name_en": "Geography", "name_pt": "Geografia"},
    {"id": "23", "name_en": "History", "name_pt": "História"},
    {"id": "24", "name_en": "Politics", "name_pt": "Política"},
    {"id": "25", "name_en": "Art", "name_pt": "Arte & Cultura"},
    {"id": "26", "name_en": "Celebrities", "name_pt": "Celebridades"},
    {"id": "27", "name_en": "Animals", "name_pt": "Animais & Fauna"},
    {"id": "28", "name_en": "Vehicles", "name_pt": "Veículos & Automóveis"},
    {"id": "29", "name_en": "Entertainment: Comics", "name_pt": "Entretenimento: Quadrinhos & HQs"},
    {"id": "30", "name_en": "Science: Gadgets", "name_pt": "Ciência: Gadgets & Dispositivos"},
    {"id": "31", "name_en": "Entertainment: Japanese Anime & Manga", "name_pt": "Entretenimento: Animes & Mangás"},
    {"id": "32", "name_en": "Entertainment: Cartoon & Animations", "name_pt": "Entretenimento: Desenhos Animados"},
]

CATEGORY_ID_TO_NAME: Dict[str, str] = {cat["id"]: cat["name_pt"] for cat in OPENTDB_CATEGORIES}


def get_category_friendly_name(cat_id_or_name: Optional[str]) -> str:
    """Retorna o nome legível em português correspondente ao ID ou nome da categoria."""
    if not cat_id_or_name:
        return "Música"
    cleaned = str(cat_id_or_name).strip()
    if cleaned in CATEGORY_ID_TO_NAME and cleaned != "any":
        return CATEGORY_ID_TO_NAME[cleaned]
    # Se já for nome por extenso
    for cat in OPENTDB_CATEGORIES:
        if cat["name_en"].lower() == cleaned.lower() or cat["name_pt"].lower() == cleaned.lower():
            return cat["name_pt"]
    return cleaned


async def translate_single_text(text: str, source: str = "en", target: str = "pt") -> str:
    """
    Traduz um texto individual utilizando primariamente GoogleTranslator (deep_translator)
    com fallback resiliente para a API Google Translate HTTP sem cookies para evitar erros 429.
    """
    if not text or not text.strip():
        return text

    clean_source = "auto" if source == "auto" else source
    clean_target = target.lower()

    # Se idioma de origem e destino forem iguais
    if clean_source != "auto" and clean_source == clean_target:
        return text

    # 1. Tentativa via deep_translator GoogleTranslator
    try:
        from deep_translator import GoogleTranslator

        translator = GoogleTranslator(source=clean_source, target=clean_target)
        result = translator.translate(text)
        if result and result.strip():
            return html.unescape(result).strip()
    except Exception as e:
        logger.debug(f"[Translation] deep_translator Google falhou ({e}), usando fallback API...")

    # 2. Fallback resiliente via endpoint público do Google Translate (gtx)
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(
                "https://translate.googleapis.com/translate_a/single",
                params={
                    "client": "gtx",
                    "sl": clean_source,
                    "tl": clean_target,
                    "dt": "t",
                    "q": text,
                },
            )
            if resp.status_code == 200:
                data = resp.json()
                if data and isinstance(data, list) and len(data) > 0 and isinstance(data[0], list):
                    translated = "".join(part[0] for part in data[0] if part and part[0])
                    if translated.strip():
                        return html.unescape(translated).strip()
    except Exception as e:
        logger.warning(f"[Translation] Erro no fallback Google Translate: {e}")

    return text


async def translate_quiz_item(
    question: str,
    options: List[str],
    source: str = "en",
    target: str = "pt",
) -> Tuple[str, List[str]]:
    """
    Traduz o enunciado da questão e suas alternativas.
    Utiliza agrupamento em chamada única para minimizar conexões e prevenir 'TooManyRequests',
    com fallback individual se o particionamento falhar.
    """
    clean_q = html.unescape(question).strip()
    clean_options = [html.unescape(opt).strip() for opt in options]

    if target == "en" and source == "en":
        return clean_q, clean_options

    delimiter = "\n====\n"
    combined_payload = delimiter.join([clean_q] + clean_options)

    translated_combined = await translate_single_text(combined_payload, source=source, target=target)
    parts = [p.strip() for p in translated_combined.split("====")]

    # Se a divisão preservou o número exato de fragmentos (1 pergunta + N opções)
    if len(parts) == 1 + len(clean_options):
        trans_q = parts[0]
        trans_opts = parts[1:]
        return trans_q, trans_opts

    # Fallback seguro: traduz linha a linha com pequeno delay
    logger.debug("[Translation] Partição composta divergiu, traduzindo fragmentos individualmente...")
    trans_q = await translate_single_text(clean_q, source=source, target=target)
    trans_opts: List[str] = []
    for opt in clean_options:
        await asyncio.sleep(0.1)
        trans_opt = await translate_single_text(opt, source=source, target=target)
        trans_opts.append(trans_opt)

    return trans_q, trans_opts


async def translate_stored_questions(
    db: Session,
    target_lang: str = "pt",
    source_lang: str = "auto",
    question_ids: Optional[List[int]] = None,
    batch_size: int = 5,
    delay_between_batches: float = 0.25,
) -> Dict[str, Any]:
    """
    Traduz de forma assíncrona questões já armazenadas no banco SQLite,
    atualizando enunciado, alternativas e categoria mantendo a integridade da resposta correta.
    """
    query = db.query(QuizQuestion)
    if question_ids and len(question_ids) > 0:
        query = query.filter(QuizQuestion.id.in_(question_ids))

    questions_to_translate: List[QuizQuestion] = query.all()
    total_count = len(questions_to_translate)

    if total_count == 0:
        return {
            "translated_count": 0,
            "target_lang": target_lang,
            "message": "Nenhuma pergunta localizada para tradução.",
            "questions": [],
        }

    translated_records: List[QuizQuestion] = []

    # Processamento em lotes controlados para proteger contra rate limit
    for idx, q_obj in enumerate(questions_to_translate):
        try:
            curr_opts = q_obj.options if isinstance(q_obj.options, list) else []
            trans_q, trans_opts = await translate_quiz_item(
                question=q_obj.question,
                options=curr_opts,
                source=source_lang,
                target=target_lang,
            )

            q_obj.question = trans_q
            q_obj.options = trans_opts

            # Se categoria for identificável ou estiver em inglês
            if q_obj.category:
                q_obj.category = get_category_friendly_name(q_obj.category)

            translated_records.append(q_obj)

            # Delay entre questões e commit periódico
            if (idx + 1) % batch_size == 0:
                db.commit()
                await asyncio.sleep(delay_between_batches)
            else:
                await asyncio.sleep(0.1)

        except Exception as err:
            logger.error(f"[Translation] Erro ao traduzir pergunta ID {q_obj.id}: {err}")
            continue

    db.commit()

    return {
        "translated_count": len(translated_records),
        "target_lang": target_lang,
        "message": f"{len(translated_records)} de {total_count} perguntas traduzidas com sucesso para '{target_lang}'.",
        "questions": translated_records,
    }
