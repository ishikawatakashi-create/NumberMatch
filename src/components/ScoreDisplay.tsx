type ScoreDisplayProps = {
  score: number;
};

export function ScoreDisplay({ score }: ScoreDisplayProps) {
  return (
    <section className="scoreBlock">
      <div className="scoreValue">{score.toLocaleString()}</div>
    </section>
  );
}
