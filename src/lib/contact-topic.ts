export type ContactFormType = 'general' | 'partner' | 'volunteer' | 'media' | 'donate';

export type HelpWithOption =
  | ''
  | 'Partnership'
  | 'Funding'
  | 'Volunteer'
  | 'Report a concern'
  | 'Media'
  | 'Others';

export type MessageHintKey =
  | 'formMessageHint'
  | 'formMessageHintDonate'
  | 'formMessageHintVolunteer'
  | 'formMessageHintPartner'
  | 'formMessageHintQuestion'
  | 'formMessageHintMedia'
  | 'formMessageHintConcern';

export interface ResolvedContactTopic {
  formType: ContactFormType;
  helpWith: HelpWithOption;
  messageHintKey: MessageHintKey;
}

const DEFAULT_TOPIC: ResolvedContactTopic = {
  formType: 'general',
  helpWith: '',
  messageHintKey: 'formMessageHint',
};

const TOPIC_MAP: Record<string, ResolvedContactTopic> = {
  general: DEFAULT_TOPIC,
  donate: {
    formType: 'donate',
    helpWith: 'Funding',
    messageHintKey: 'formMessageHintDonate',
  },
  funding: {
    formType: 'donate',
    helpWith: 'Funding',
    messageHintKey: 'formMessageHintDonate',
  },
  volunteer: {
    formType: 'volunteer',
    helpWith: 'Volunteer',
    messageHintKey: 'formMessageHintVolunteer',
  },
  partner: {
    formType: 'partner',
    helpWith: 'Partnership',
    messageHintKey: 'formMessageHintPartner',
  },
  partnership: {
    formType: 'partner',
    helpWith: 'Partnership',
    messageHintKey: 'formMessageHintPartner',
  },
  question: {
    formType: 'general',
    helpWith: 'Others',
    messageHintKey: 'formMessageHintQuestion',
  },
  other: {
    formType: 'general',
    helpWith: 'Others',
    messageHintKey: 'formMessageHintQuestion',
  },
  media: {
    formType: 'media',
    helpWith: 'Media',
    messageHintKey: 'formMessageHintMedia',
  },
  concern: {
    formType: 'general',
    helpWith: 'Report a concern',
    messageHintKey: 'formMessageHintConcern',
  },
};

const HELP_WITH_MAP: Record<Exclude<HelpWithOption, ''>, Pick<ResolvedContactTopic, 'formType' | 'messageHintKey'>> = {
  Partnership: {
    formType: 'partner',
    messageHintKey: 'formMessageHintPartner',
  },
  Funding: {
    formType: 'donate',
    messageHintKey: 'formMessageHintDonate',
  },
  Volunteer: {
    formType: 'volunteer',
    messageHintKey: 'formMessageHintVolunteer',
  },
  'Report a concern': {
    formType: 'general',
    messageHintKey: 'formMessageHintConcern',
  },
  Media: {
    formType: 'media',
    messageHintKey: 'formMessageHintMedia',
  },
  Others: {
    formType: 'general',
    messageHintKey: 'formMessageHintQuestion',
  },
};

export function resolveContactTopic(rawTopic: string | null | undefined): ResolvedContactTopic {
  const key = (rawTopic ?? '').trim().toLowerCase();
  return TOPIC_MAP[key] ?? DEFAULT_TOPIC;
}

export function resolveHelpWithSelection(
  helpWith: string,
): Pick<ResolvedContactTopic, 'formType' | 'messageHintKey'> {
  if (helpWith in HELP_WITH_MAP) {
    return HELP_WITH_MAP[helpWith as Exclude<HelpWithOption, ''>];
  }
  return {
    formType: DEFAULT_TOPIC.formType,
    messageHintKey: DEFAULT_TOPIC.messageHintKey,
  };
}
