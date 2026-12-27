import { useEffect, useMemo, useRef, useState } from 'react';
import type { RoomMode, RoomState, RoomViewer } from '../../lib/roomSimulator';
import type { QuestionnaireAnswer } from '../../types/questionnaire';
import { addedWork, focusOf, roomArea, roomFromAnswers, roomHeight } from '../../utils/roomFromAnswers';
import { dateLocale, t } from '../../i18n';

interface Props {
  answers: Record<string, QuestionnaireAnswer>;
  questionIndex: string | undefined;
  /** O dispositivo não consegue mostrar o 3D */
  onUnavailable: () => void;
}

const format = (value: number, digits = 2) =>
  value.toLocaleString(dateLocale(), { maximumFractionDigits: digits });

export default function RoomSimulator({ answers, questionIndex, onUnavailable }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<RoomViewer | null>(null);
  const shownRef = useRef<RoomState | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<RoomMode>('maquete');

  const room = useMemo(() => roomFromAnswers(answers), [answers]);
  const focus = focusOf(questionIndex);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let cancelled = false;
    const canvas = document.createElement('canvas');
    stage.prepend(canvas);

    import('../../lib/roomSimulator')
      .then(({ RoomViewer }) => {
        if (cancelled) return;
        const viewer = new RoomViewer(canvas);
        viewer.onLost = onUnavailable;
        viewerRef.current = viewer;
        setReady(true);
      })
      .catch(error => {
        console.error('Simulador 3D indisponível', error);
        if (!cancelled) onUnavailable();
      });

    return () => {
      cancelled = true;
      viewerRef.current?.dispose();
      viewerRef.current = null;
      shownRef.current = null;
      canvas.remove();
      setReady(false);
    };
  }, [onUnavailable]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer) return;
    const before = shownRef.current;
    viewer.focus = focus;

    try {
      if (!before || JSON.stringify(before) !== JSON.stringify(room)) {
        viewer.build(room, viewer.E.mobile ? 2 : 4);
        shownRef.current = room;
      }
      if (!before) viewer.start();
    } catch (error) {
      console.error('Simulador 3D indisponível', error);
      onUnavailable();
      return;
    }

    const added = before && addedWork(before, room);
    if (added) viewer.show(added.shot, added.value, room);
    else viewer.go(focus);
  }, [ready, room, focus, onUnavailable]);

  const changeMode = (next: RoomMode) => {
    setMode(next);
    viewerRef.current?.go(null, next);
  };

  const area = roomArea(answers);
  const height = roomHeight(answers);
  const outOfScale = (area !== null && area !== room.area) || (height !== null && height !== room.altura);

  return (
    <div className="room-sim" ref={stageRef} role="group" aria-label={t('Simulador 3D da sala')}>
      <div className="room-sim__label" aria-live="polite">
        {area === null
          ? t('Sala de exemplo, {{area}} m²', { area: format(room.area) })
          : t('A sua sala, {{area}} m²', { area: format(area) })}
        {outOfScale && <small>{t('Maquete fora de escala: a medida indicada sai dos limites do desenho')}</small>}
      </div>

      {!ready && <div className="room-sim__loading">{t('A preparar a sala…')}</div>}

      <div className="room-sim__modes" role="group" aria-label={t('Vista')}>
        <button type="button" aria-pressed={mode === 'maquete'} onClick={() => changeMode('maquete')}>{t('Maquete')}</button>
        <button type="button" aria-pressed={mode === 'interior'} onClick={() => changeMode('interior')}>{t('Interior')}</button>
      </div>
    </div>
  );
}
