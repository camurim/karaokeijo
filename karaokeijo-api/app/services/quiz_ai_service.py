import asyncio
import json
import logging
import os
import re
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, status
from pydantic import ValidationError

from app.core.config import settings
from app.schemas.schemas import (
    QuizQuestionInput,
    QuizQuestionOutput,
    QuizReviewBatchResponse,
)

logger = logging.getLogger("karaokeijo.quiz_ai")

SYSTEM_INSTRUCTION = """Você é um Revisor Cultural e Linguístico Bilíngue (EN -> PT-BR) altamente especializado em Música, Karaokê, Cultura Pop, Cinema e Entretenimento.
Sua missão é revisar, corrigir e aprimorar perguntas e respostas de quiz traduzidas (originadas de bancos em inglês como Open Trivia DB), eliminando traduções literais, robóticas ou 'macarrônicas', adaptando o texto para um Português do Brasil natural, dinâmico e envolvente para competições de karaokê.

DIRETRIZES FUNDAMENTAIS OBRIGATÓRIAS:
1. Diretriz 1 - Gramática, Concordância e Naturalidade (PT-BR):
   - Corrija erros gramaticais, ortografia, pontuação e concordância verbal/nominal em Português do Brasil.
   - Elimine construções artificiais ou traduções 'ao pé da letra'. O enunciado e as alternativas devem soar naturais para o público brasileiro.

2. Diretriz 2 - PRESERVAÇÃO DE NOMES PRÓPRIOS E CULTURA POP (REGRA DE OURO):
   - NUNCA, sob hipótese alguma, traduza nomes próprios de:
     * Bandas, grupos musicais e DJs (ex: 'Queen', 'The Rolling Stones', 'Smells Like Teen Spirit', 'Iron Maiden', 'The Beatles', 'The Who', 'Pearl Jam', 'Guns N\' Roses', 'Soundgarden', 'Alice in Chains', 'Pink Floyd', 'AC/DC').
     * Artistas, cantores, instrumentistas e celebridades (ex: 'Freddie Mercury', 'Michael Jackson', 'David Bowie', 'Kurt Cobain', 'Beyoncé', 'Bob Dylan').
     * Títulos originais de músicas e singles consagrados (ex: 'Smells Like Teen Spirit', 'Bohemian Rhapsody', 'Billie Jean', 'Hotel California', 'Sweet Child O\' Mine').
     * Títulos de álbuns, gravadoras e turnês (ex: 'Nevermind', 'The Dark Side of the Moon', 'Abbey Road', 'Motown', 'Sub Pop', 'Atlantic Records').
     * Personagens, slogans e referências icônicas da cultura pop e cinema consolidadas em inglês.

3. Diretriz 3 - Contexto Mestre do Texto Original em Inglês:
   - Se o texto original em inglês ('original_question' e 'original_options') for fornecido juntamente ao texto já traduzido, utilize o original como contexto mestre supremo para resolver quaisquer dúvidas de tradução ou ambiguidades.

4. Diretriz 4 - Preservação Estrita do Gabarito e Correspondência de Alternativas:
   - Cada pergunta DEVE conter exatamente 4 alternativas no array 'options'.
   - Cada alternativa deve manter exatamente a sua MESMA posição/índice relativo de entrada (índices 0, 1, 2 e 3).
   - O índice 'correct_option_index' NUNCA deve ser alterado (não troque a alternativa correta de lugar). A alternativa que estiver no índice correto de entrada DEVE permanecer no mesmo índice de saída, traduzida ou corrigida adequadamente.

5. Formato de Saída Estruturado:
   - Retorne exclusivamente um JSON estrito correspondente ao schema solicitado com o campo 'reviewed_questions'.
   - Sem preâmbulos, sem markdown adicional além do JSON puro e sem comentários."""


def check_ai_api_key() -> str:
    """
    Verifica se a chave de API de IA está configurada no ambiente (.env).
    Lança HTTPException com status 400 e mensagem clara se ausente.
    """
    api_key = (
        settings.AI_API_KEY
        or os.getenv("AI_API_KEY")
        or os.getenv("GEMINI_API_KEY")
        or os.getenv("OPENAI_API_KEY")
    )

    if not api_key or not str(api_key).strip():
        logger.error("[QuizAIService] AI_API_KEY não encontrada no arquivo .env ou variáveis de ambiente.")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Chave de API de IA ('AI_API_KEY') não configurada no arquivo de ambiente (.env). "
                "Para utilizar a revisão inteligente de perguntas de quiz, configure a variável "
                "AI_API_KEY no seu arquivo .env com a chave do provedor (ex: Google Gemini ou OpenAI)."
            ),
        )
    return str(api_key).strip()


def _get_provider_and_model() -> tuple[str, str]:
    """Determina o provedor ('gemini' ou 'openai') e o nome do modelo a ser utilizado."""
    model_name = settings.AI_MODEL_NAME or "gemini-1.5-flash"
    if settings.AI_PROVIDER:
        provider = settings.AI_PROVIDER.lower().strip()
    elif model_name.startswith(("gpt-", "o1-", "o3-", "o4-", "text-davinci")):
        provider = "openai"
    else:
        provider = "gemini"
    return provider, model_name


def _build_user_prompt(questions: List[QuizQuestionInput]) -> str:
    """Constrói o payload JSON dos dados de entrada a serem revisados pelo modelo."""
    serialized_questions = []
    for q in questions:
        item: Dict[str, Any] = {
            "id": q.id,
            "question": q.question,
            "options": q.options,
            "correct_option_index": q.correct_option_index,
        }
        if q.original_question:
            item["original_question"] = q.original_question
        if q.original_options:
            item["original_options"] = q.original_options
        if q.category:
            item["category"] = q.category
        if q.difficulty:
            item["difficulty"] = q.difficulty
        serialized_questions.append(item)

    prompt = (
        "Revise cuidadosamente a seguinte lista de perguntas de quiz aplicando todas as diretrizes culturais e linguísticas.\n"
        "Retorne os resultados estruturados estritamente conforme o schema JSON solicitado.\n\n"
        f"Dados de entrada:\n{json.dumps(serialized_questions, ensure_ascii=False, indent=2)}"
    )
    return prompt


def _parse_and_validate_ai_response(
    raw_text: str, questions: List[QuizQuestionInput]
) -> List[QuizQuestionOutput]:
    """
    Decodifica o texto JSON retornado pela LLM e aplica salvaguardas de conformidade:
    - Garante que 'correct_option_index' permaneça exatamente o mesmo do input.
    - Garante que a lista de opções contenha exatamente 4 itens.
    - Garante a correspondência dos IDs.
    """
    clean_text = raw_text.strip()
    if clean_text.startswith("```"):
        clean_text = re.sub(r"^```(?:json)?\s*", "", clean_text, flags=re.IGNORECASE)
        clean_text = re.sub(r"\s*```$", "", clean_text)
    clean_text = clean_text.strip()

    try:
        data = json.loads(clean_text)
    except json.JSONDecodeError as decode_err:
        logger.error(f"[QuizAIService] Falha ao decodificar JSON retornado pela IA: {decode_err}\nTexto bruto: {raw_text[:500]}")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Resposta da IA não é um JSON válido: {decode_err}",
        )

    reviewed_items: List[Dict[str, Any]] = []
    if isinstance(data, list):
        reviewed_items = data
    elif isinstance(data, dict):
        if "reviewed_questions" in data and isinstance(data["reviewed_questions"], list):
            reviewed_items = data["reviewed_questions"]
        elif "questions" in data and isinstance(data["questions"], list):
            reviewed_items = data["questions"]
        else:
            reviewed_items = [data]

    # Mapeia os outputs por ID ou posição
    outputs_by_id: Dict[int, Dict[str, Any]] = {}
    for item in reviewed_items:
        if isinstance(item, dict) and item.get("id") is not None:
            try:
                outputs_by_id[int(item["id"])] = item
            except (ValueError, TypeError):
                pass

    final_results: List[QuizQuestionOutput] = []

    for idx, inp in enumerate(questions):
        matched_raw: Optional[Dict[str, Any]] = None
        if inp.id is not None and inp.id in outputs_by_id:
            matched_raw = outputs_by_id[inp.id]
        elif idx < len(reviewed_items):
            matched_raw = reviewed_items[idx]

        if matched_raw:
            revised_q = str(matched_raw.get("question") or inp.question).strip()
            revised_opts = matched_raw.get("options")
            if not isinstance(revised_opts, list) or len(revised_opts) != 4:
                logger.warning(
                    f"[QuizAIService] Opções inválidas retornadas para questão {inp.id or idx}. "
                    "Preservando alternativas originais."
                )
                revised_opts = inp.options
            else:
                revised_opts = [str(opt).strip() for opt in revised_opts]

            # Diretriz 4: NUNCA trocar o gabarito. Preserva estritamente o índice de entrada.
            final_results.append(
                QuizQuestionOutput(
                    id=inp.id,
                    question=revised_q,
                    options=revised_opts,
                    correct_option_index=inp.correct_option_index,
                    explanation=matched_raw.get("explanation")
                    or "Revisão linguística e cultural aplicada com sucesso.",
                    category=matched_raw.get("category") or inp.category or "geral",
                )
            )
        else:
            # Fallback seguro caso a IA tenha omitido a questão no batch
            final_results.append(
                QuizQuestionOutput(
                    id=inp.id,
                    question=inp.question,
                    options=inp.options,
                    correct_option_index=inp.correct_option_index,
                    explanation="Mantido original (questão não retornada pela IA).",
                    category=inp.category or "geral",
                )
            )

    return final_results


async def _call_gemini_api(
    api_key: str, model_name: str, user_prompt: str
) -> str:
    """Executa a chamada assíncrona ao Google Gemini via SDK 'google-genai'."""
    try:
        from google import genai
        from google.genai import types

        # Mapeamento preventivo de modelos legados/descontinuados
        legacy_model_map = {
            "gemini-1.5-flash": "gemini-3.5-flash",
            "gemini-1.5-pro": "gemini-3.5-flash",
            "gemini-2.5-flash": "gemini-3.5-flash",
            "gemini-2.5-flash-lite": "gemini-3.5-flash-lite",
            "gemini-1.0-pro": "gemini-3.5-flash",
        }
        effective_model = legacy_model_map.get(model_name.strip(), model_name.strip())

        client = genai.Client(api_key=api_key)
        config = types.GenerateContentConfig(
            system_instruction=SYSTEM_INSTRUCTION,
            response_mime_type="application/json",
            response_schema=QuizReviewBatchResponse,
            temperature=0.2,
        )

        candidate_models = [effective_model]
        for fallback in ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.8-flash"]:
            if fallback not in candidate_models:
                candidate_models.append(fallback)

        last_error: Optional[Exception] = None
        for candidate in candidate_models:
            try:
                logger.info(f"[QuizAIService] Enviando requisição para Google Gemini com o modelo '{candidate}'...")
                response = await client.aio.models.generate_content(
                    model=candidate,
                    contents=user_prompt,
                    config=config,
                )

                if not response or not response.text:
                    raise HTTPException(
                        status_code=status.HTTP_502_BAD_GATEWAY,
                        detail="Google Gemini retornou uma resposta vazia.",
                    )

                return response.text
            except HTTPException:
                raise
            except Exception as candidate_exc:
                err_str = str(candidate_exc)
                last_error = candidate_exc

                # Se for erro fatal de autenticação ou cota, não adianta tentar outros modelos
                if "API_KEY_INVALID" in err_str or "unregistered" in err_str or "401" in err_str:
                    logger.error(f"[QuizAIService] Chave inválida no modelo '{candidate}': {err_str}")
                    raise HTTPException(
                        status_code=status.HTTP_401_UNAUTHORIZED,
                        detail=f"Chave de API do Google Gemini inválida ou não autorizada: {err_str}",
                    )
                if "RESOURCE_EXHAUSTED" in err_str or "429" in err_str or "quota" in err_str.lower():
                    logger.error(f"[QuizAIService] Cota excedida no modelo '{candidate}': {err_str}")
                    raise HTTPException(
                        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                        detail=f"Cota de requisições do Google Gemini excedida: {err_str}",
                    )

                # Se for 404 (modelo inexistente/descontinuado) ou 503 (alta demanda temporária), tenta o próximo modelo
                if (
                    "404" in err_str
                    or "NOT_FOUND" in err_str
                    or "503" in err_str
                    or "UNAVAILABLE" in err_str
                    or "not found" in err_str.lower()
                ):
                    logger.warning(
                        f"[QuizAIService] Modelo '{candidate}' indisponível ({err_str[:120]}). Tentando próximo modelo na lista..."
                    )
                    continue

                logger.error(f"[QuizAIService] Erro inesperado com modelo '{candidate}': {err_str}")
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"Falha na comunicação com o serviço Google Gemini ({candidate}): {err_str}",
                )

        if last_error:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Falha na comunicação com os modelos Google Gemini: {str(last_error)}",
            )

        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Nenhum modelo Google Gemini respondeu com sucesso.",
        )
    except HTTPException:
        raise
    except Exception as exc:
        err_str = str(exc)
        logger.error(f"[QuizAIService] Erro ao comunicar com Google Gemini: {err_str}")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Falha na comunicação com o serviço Google Gemini: {err_str}",
        )


async def _call_openai_api(
    api_key: str, model_name: str, user_prompt: str
) -> str:
    """Executa a chamada assíncrona à API OpenAI via SDK 'openai'."""
    try:
        from openai import AsyncOpenAI

        client_kwargs: Dict[str, Any] = {"api_key": api_key}
        if settings.AI_BASE_URL:
            client_kwargs["base_url"] = settings.AI_BASE_URL

        client = AsyncOpenAI(**client_kwargs)

        try:
            # Tentativa primária com beta.chat.completions.parse para Pydantic estrito
            completion = await client.beta.chat.completions.parse(
                model=model_name,
                messages=[
                    {"role": "system", "content": SYSTEM_INSTRUCTION},
                    {"role": "user", "content": user_prompt},
                ],
                response_format=QuizReviewBatchResponse,
                temperature=0.2,
            )
            if completion.choices and completion.choices[0].message.content:
                return completion.choices[0].message.content
        except Exception as parse_exc:
            logger.debug(f"[QuizAIService] OpenAI completions.parse falhou ({parse_exc}), usando completions json_object...")

        # Fallback via chat.completions padrão com response_format json_object
        response = await client.chat.completions.create(
            model=model_name,
            messages=[
                {"role": "system", "content": SYSTEM_INSTRUCTION},
                {"role": "user", "content": user_prompt},
            ],
            response_format={"type": "json_object"},
            temperature=0.2,
        )

        content = response.choices[0].message.content
        if not content:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="OpenAI retornou uma resposta com conteúdo vazio.",
            )
        return content

    except HTTPException:
        raise
    except Exception as exc:
        err_str = str(exc)
        logger.error(f"[QuizAIService] Erro ao comunicar com OpenAI: {err_str}")
        if "invalid_api_key" in err_str or "401" in err_str:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Chave de API OpenAI inválida ou não autorizada: {err_str}",
            )
        if "rate_limit_exceeded" in err_str or "429" in err_str:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Limite de requisições OpenAI excedido: {err_str}",
            )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Falha na comunicação com o serviço OpenAI: {err_str}",
        )


async def review_quiz_questions(
    questions: list[QuizQuestionInput],
) -> list[QuizQuestionOutput]:
    """
    Processa assincronamente uma ou mais questões de quiz através de modelo de IA Generativa.
    Aplica revisão linguística (PT-BR) e cultural, preservando nomes próprios, títulos de músicas,
    bandas e a integridade da resposta correta.
    """
    if not questions:
        return []

    # Validação e obtenção da chave de API configurada
    api_key = check_ai_api_key()
    provider, model_name = _get_provider_and_model()

    logger.info(
        f"[QuizAIService] Iniciando revisão de {len(questions)} pergunta(s) via provedor '{provider}' "
        f"com modelo '{model_name}'..."
    )

    user_prompt = _build_user_prompt(questions)

    if provider == "openai":
        raw_response = await _call_openai_api(
            api_key=api_key, model_name=model_name, user_prompt=user_prompt
        )
    else:
        raw_response = await _call_gemini_api(
            api_key=api_key, model_name=model_name, user_prompt=user_prompt
        )

    reviewed_questions = _parse_and_validate_ai_response(raw_response, questions)
    logger.info(
        f"[QuizAIService] Revisão concluída com sucesso para {len(reviewed_questions)} questão(ões)."
    )
    return reviewed_questions
