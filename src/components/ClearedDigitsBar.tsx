import { DIGITS } from '../constants';

type ClearedDigitsBarProps = {
  clearedDigits: Set<number>;
  stage: number;
  validPairCount: number;
};

function CheckIcon() {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <path d="M2 6.4 4.6 9 10 3.6" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
    </svg>
  );
}

function PairIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M6.1 3.7A2.9 2.9 0 1 1 4.9 9.2h2.2m1.8-1.7 2.2 2.2m2.8 6.6A2.9 2.9 0 1 1 12.7 11h2.3m-9.8 0h4.5"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.6"
      />
    </svg>
  );
}

export function ClearedDigitsBar({ clearedDigits, stage, validPairCount }: ClearedDigitsBarProps) {
  return (
    <section className="boardMetaBar">
      <div className="boardMetaSide">
        <span className="boardMetaLabel">ステージ</span>
        <strong className="boardMetaPrimary">{stage}</strong>
      </div>
      <div className="clearedDigitsStrip">
        <span className="boardMetaLabel boardMetaLabelCenter">クリアした数字</span>
        <div className="clearedDigitsTrack">
          {DIGITS.map((digit) => {
            const cleared = clearedDigits.has(digit);
            return (
              <div key={digit} className={`digitToken ${cleared ? 'isCleared' : ''}`}>
                <span>{digit}</span>
                {cleared ? (
                  <small className="digitTokenCheck">
                    <CheckIcon />
                  </small>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
      <div className="boardMetaSide boardMetaSideEnd">
        <span className="boardMetaLabel">候補</span>
        <strong className="boardMetaSecondary">
          <PairIcon />
          {validPairCount.toLocaleString()}
        </strong>
      </div>
    </section>
  );
}
