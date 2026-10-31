
async function forwardChannelPost(msg) {
  if (!TG_TOKEN || !SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
    throw new Error('Faltan variables de Telegram o Supabase.');
  }

  if (
    !Number.isSafeInteger(TG_SOURCE_CHANNEL) ||
    !Number.isSafeInteger(TG_GROUP) ||
    !TG_SOURCE_CHANNEL ||
    !TG_GROUP
  ) {
    throw new Error(
      'TG_SOURCE_CHANNEL y TG_GROUP deben contener IDs numéricos válidos.'
    );
  }

  if (TG_SOURCE_CHANNEL === TG_GROUP) {
    throw new Error(
      'El canal de origen y el grupo de destino tienen el mismo ID.'
    );
  }

  if (Number(msg.chat?.id) !== TG_SOURCE_CHANNEL) {
    console.log('[REENVIO] Canal ignorado:', msg.chat?.id);
    return;
  }

  if (msg.is_automatic_forward) {
    console.log(
      '[REENVIO] Publicación automática vinculada ignorada:',
      msg.message_id
    );
    return;
  }

  const classification = classifyChannelPost(msg);

  if (classification.ignored) {
    console.log('[REENVIO] Publicación excluida:', {
      messageId: msg.message_id,
      reason: classification.reason
    });
    return;
  }

  const isNew = await reserveChannelPost(msg);

  if (!isNew) {
    console.log(
      '[REENVIO] Publicación duplicada; no se reenvía:',
      msg.message_id
    );
    return;
  }

  try {
    // ==========================================
    // DIAGNOSTICO DEL CANAL DE ORIGEN
    // ==========================================

    let sourceChat = null;

    try {
      sourceChat = await telegramApi('getChat', {
        chat_id: TG_SOURCE_CHANNEL
      });
    } catch (diagnosticError) {
      console.error(
        '[REENVIO DIAGNOSTICO] Error consultando el canal:',
        diagnosticError.message
      );
    }

    console.log('[REENVIO DIAGNOSTICO]', {
      channelId: sourceChat?.id ?? TG_SOURCE_CHANNEL,
      channelType: sourceChat?.type ?? null,
      channelTitle: sourceChat?.title ?? null,

      hasProtectedContent:
        sourceChat?.has_protected_content ?? null,

      messageProtected:
        msg.has_protected_content ?? null,

      authorSignature:
        msg.author_signature ?? null,

      isAutomaticForward:
        Boolean(msg.is_automatic_forward),

      messageId: msg.message_id,

      destinationGroup: TG_GROUP,

      destinationTopic:
        classification.topicId ?? null,

      category: classification.category
    });

    // ==========================================
    // COMPROBAR PROTECCION DEL CONTENIDO
    // ==========================================

    if (
      sourceChat?.has_protected_content === true ||
      msg.has_protected_content === true
    ) {
      console.error(
        '[REENVIO BLOQUEADO] Telegram indica que el contenido está protegido.'
      );

      await releaseChannelPostReservation(msg.message_id);
      return;
    }

    // ==========================================
    // PREPARAR REENVIO
    // ==========================================

    const payload = {
      chat_id: TG_GROUP,
      from_chat_id: TG_SOURCE_CHANNEL,
      message_id: msg.message_id
    };

    if (classification.topicId) {
      payload.message_thread_id = classification.topicId;
    }

    // ==========================================
    // REENVIAR AL TEMA CORRESPONDIENTE
    // ==========================================

    const forwarded = await telegramApi(
      'forwardMessage',
      payload
    );

    console.log('[REENVIO] Mensaje enviado a Telegram:', {
      sourceMessageId: msg.message_id,
      destinationChatId: TG_GROUP,
      destinationMessageId: forwarded.message_id,
      destinationThreadId:
        forwarded.message_thread_id || null
    });

    // ==========================================
    // INDEXAR EN SUPABASE PARA #BUSCO
    // ==========================================

    const indexed = await indexGroupMessage(forwarded);

    console.log('[REENVIO] Publicación reenviada correctamente:', {
      sourceMessageId: msg.message_id,
      destinationChatId: TG_GROUP,
      destinationMessageId: forwarded.message_id,
      destinationThreadId:
        forwarded.message_thread_id || null,
      category: classification.category,
      indexedInSupabase: indexed
    });

  } catch (error) {

    try {
      await releaseChannelPostReservation(msg.message_id);
    } catch (releaseError) {
      console.error(
        '[REENVIO] No se pudo liberar la reserva:',
        releaseError.message
      );
    }

    console.error('[REENVIO ERROR DETALLADO]', {
      message: error.message,
      sourceChannel: TG_SOURCE_CHANNEL,
      destinationGroup: TG_GROUP,
      sourceMessageId: msg.message_id,
      sourceProtected:
        msg.has_protected_content ?? null,
      authorSignature:
        msg.author_signature ?? null,
      category: classification.category,
      destinationTopic:
        classification.topicId ?? null
    });

    throw error;
  }
}
