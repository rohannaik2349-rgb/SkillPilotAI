import { describe, it, expect } from 'vitest';
import { heuristicClassifyTopic } from '../services/ai/topicClassifier.js';

describe('Universal subject-aware topic classifier', () => {
  it('classifies biology/science topics without forcing code', () => {
    const res = heuristicClassifyTopic('Explain photosynthesis in plants');
    expect(res.domain).toBe('science');
    expect(res.requiresCode).toBe(false);
  });

  it('classifies anatomy topics without forcing code', () => {
    const res = heuristicClassifyTopic('How does the human heart work?');
    expect(res.domain).toBe('science');
    expect(res.requiresCode).toBe(false);
  });

  it('classifies physics topics without forcing code', () => {
    const res = heuristicClassifyTopic("Explain Newton's laws of motion");
    expect(res.domain).toBe('science');
    expect(res.requiresCode).toBe(false);
  });

  it('classifies history/civics topics without forcing code', () => {
    const res = heuristicClassifyTopic('Explain the history of the Indian Constitution');
    expect(res.domain).toBe('history_civics');
    expect(res.requiresCode).toBe(false);
  });

  it('classifies programming and SQL topics with requiresCode=true', () => {
    const java = heuristicClassifyTopic('Teach Java inheritance');
    const sql = heuristicClassifyTopic('Explain SQL normalization');
    expect(java.domain).toBe('programming');
    expect(java.requiresCode).toBe(true);
    expect(sql.domain).toBe('programming');
    expect(sql.requiresCode).toBe(true);
  });
});
