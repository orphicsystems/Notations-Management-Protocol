import { z } from 'zod';
import { definitions } from '../../metrics/src/index';
import { recordTypes, draftInput, QualityStatus } from './index';
import { Segment } from './enums';
export const metricIds = Object.freeze(definitions.map((d) => d.id)) as readonly [
  string,
  ...string[],
];
export const MetricId = z.enum(metricIds);
export const DecisionStatus = z.enum(['open', 'acted', 'dismissed', 'expired', 'superseded']);
export const vocabularies = Object.freeze({
  metric_ids: metricIds,
  record_types: recordTypes,
  segments: Segment.options,
  grades: ['1', '2', '3', '4', '5'] as const,
  channels: draftInput.shape.channel.options,
  quality_statuses: QualityStatus.options,
});
export const VocabularyCategory = z.enum([
  'metric_ids',
  'record_types',
  'segments',
  'grades',
  'channels',
  'quality_statuses',
]);
