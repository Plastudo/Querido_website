const CURRENCY_FORMATTER = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });

interface Props {
  value: number;
  style?: React.CSSProperties;
  /** Extra style applied only to the decimal separator + cents digits. */
  centsStyle?: React.CSSProperties;
}

/** Renders a euro amount with the cents rendered smaller than the whole-euro
 *  part — e.g. 1234,50 € → "1234" at full size, ",50 €" shrunk down. */
export default function Money({ value, style, centsStyle }: Props) {
  const parts = CURRENCY_FORMATTER.formatToParts(value);
  return (
    <span style={style}>
      {parts.map((part, i) => {
        if (part.type === 'decimal' || part.type === 'fraction') {
          return (
            <span key={i} style={{ fontSize: '0.72em', opacity: 0.82, ...centsStyle }}>
              {part.value}
            </span>
          );
        }
        return <span key={i}>{part.value}</span>;
      })}
    </span>
  );
}
