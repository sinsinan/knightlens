import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type {
  BoardThemeId,
  CustomArrow,
  MoveClassification,
  PieceColor,
  PieceType,
} from '../types/chess';
import { ChessPiece } from './ChessPieces';
import { ClassificationBadge } from './ClassificationBadge';

export const BOARD_THEMES: Record<
  BoardThemeId,
  { name: string; light: string; dark: string; highlightLight: string; highlightDark: string }
> = {
  slate: {
    name: 'Tournament Slate',
    light: '#e2e8f0',
    dark: '#64748b',
    highlightLight: '#fde68a',
    highlightDark: '#d4b14d',
  },
  walnut: {
    name: 'Walnut Wood',
    light: '#ead7b7',
    dark: '#9e7350',
    highlightLight: '#e8cb76',
    highlightDark: '#b89644',
  },
  emerald: {
    name: 'Emerald Felt',
    light: '#edf2ee',
    dark: '#497a6c',
    highlightLight: '#fde68a',
    highlightDark: '#b8b850',
  },
  midnight: {
    name: 'Midnight Navy',
    light: '#cbd5e1',
    dark: '#334155',
    highlightLight: '#bae6fd',
    highlightDark: '#38bdf8',
  },
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function squareToCoords(sq: string, flipped: boolean): { x: number; y: number } {
  const fileIdx = FILES.indexOf(sq[0]);
  const rankIdx = RANKS.indexOf(sq[1]);
  const col = flipped ? 7 - fileIdx : fileIdx;
  const row = flipped ? 7 - rankIdx : rankIdx;
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

interface ChessBoardProps {
  fen: string;
  flipped: boolean;
  theme: BoardThemeId;
  lastMove?: { from: string; to: string } | null;
  classification?: MoveClassification | null;
  bestMoveArrow?: { from: string; to: string } | null;
  previewArrow?: { from: string; to: string } | null;
  threatArrow?: { from: string; to: string } | null;
  hintSquare?: string | null;
  threatSquares?: string[];
  interactive?: boolean;
  onUserMove?: (from: string, to: string, promotion?: PieceType) => boolean;
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  flipped,
  theme,
  lastMove,
  classification,
  bestMoveArrow,
  previewArrow,
  threatArrow,
  hintSquare,
  threatSquares,
  interactive = true,
  onUserMove,
}) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [draggingFrom, setDraggingFrom] = useState<string | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [isTouchDrag, setIsTouchDrag] = useState(false);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [dragOverSq, setDragOverSq] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: PieceColor;
  } | null>(null);

  // User right-click annotations (reset automatically via key or manual clear)
  const [customArrows, setCustomArrows] = useState<CustomArrow[]>([]);
  const [highlightedSquares, setHighlightedSquares] = useState<Set<string>>(
    () => new Set(),
  );
  const rightClickStart = useRef<string | null>(null);
  const dragOriginRef = useRef<{
    x: number;
    y: number;
    sq: string;
    wasAlreadySelected: boolean;
    pointerType: string;
  } | null>(null);

  const colors = BOARD_THEMES[theme];

  const resetDragState = () => {
    setDraggingFrom(null);
    setIsDragActive(false);
    setIsTouchDrag(false);
    setDragPos(null);
    setDragOverSq(null);
    dragOriginRef.current = null;
  };

  useEffect(() => {
    setSelectedSquare(null);
    resetDragState();
    setPendingPromotion(null);
  }, [fen]);

  const { chess, boardMatrix, inCheckSquare } = useMemo(() => {
    const c = new Chess(fen);
    const matrix = c.board();
    let checkSq: string | null = null;
    if (c.inCheck()) {
      const turn = c.turn();
      for (let r = 0; r < 8; r++) {
        for (let f = 0; f < 8; f++) {
          const piece = matrix[r][f];
          if (piece && piece.type === 'k' && piece.color === turn) {
            checkSq = `${FILES[f]}${RANKS[r]}`;
          }
        }
      }
    }
    return { chess: c, boardMatrix: matrix, inCheckSquare: checkSq };
  }, [fen]);

  const legalTargets = useMemo(() => {
    const map = new Map<string, boolean>(); // square -> isCapture
    if (!selectedSquare || !interactive) return map;
    const moves = chess.moves({
      square: selectedSquare as Square,
      verbose: true,
    });
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured) || m.flags.includes('e'));
    }
    return map;
  }, [chess, selectedSquare, interactive]);

  const displayRows = flipped ? [...RANKS].reverse() : RANKS;
  const displayCols = flipped ? [...FILES].reverse() : FILES;

  const clientToSquare = (clientX: number, clientY: number): string | null => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return `${displayCols[col]}${displayRows[row]}`;
  };

  const tryMove = (from: string, to: string) => {
    if (!onUserMove || !interactive) return false;
    const piece = chess.get(from as Square);
    if (!piece) return false;

    const moves = chess.moves({ square: from as Square, verbose: true });
    const matching = moves.filter((m) => m.to === to);
    if (matching.length === 0) return false;

    if (matching.some((m) => m.promotion)) {
      setPendingPromotion({ from, to, color: piece.color });
      setSelectedSquare(null);
      return true;
    }

    const ok = onUserMove(from, to);
    if (ok) {
      setSelectedSquare(null);
      setCustomArrows([]);
      setHighlightedSquares(new Set());
    }
    return ok;
  };

  const handlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    sq: string,
  ) => {
    if (!e.isPrimary) return;
    if (e.button === 2) {
      rightClickStart.current = sq;
      return;
    }
    if (e.button !== 0 || !interactive) return;

    // Clear right-click annotations on left click
    if (customArrows.length > 0 || highlightedSquares.size > 0) {
      setCustomArrows([]);
      setHighlightedSquares(new Set());
    }

    if (pendingPromotion) return;

    // If clicking a legal target of already-selected piece, move there
    if (selectedSquare && legalTargets.has(sq)) {
      tryMove(selectedSquare, sq);
      return;
    }

    const piece = chess.get(sq as Square);
    if (piece && piece.color === chess.turn()) {
      const wasAlreadySelected = selectedSquare === sq;
      setSelectedSquare(sq);
      setDraggingFrom(sq);
      setIsDragActive(false);
      setIsTouchDrag(e.pointerType === 'touch');
      setDragPos({ x: e.clientX, y: e.clientY });
      setDragOverSq(null);
      dragOriginRef.current = {
        x: e.clientX,
        y: e.clientY,
        sq,
        wasAlreadySelected,
        pointerType: e.pointerType,
      };
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    } else {
      setSelectedSquare(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || !draggingFrom || !dragOriginRef.current) return;
    const dx = e.clientX - dragOriginRef.current.x;
    const dy = e.clientY - dragOriginRef.current.y;
    const active = isDragActive || Math.hypot(dx, dy) > 6;
    if (active && !isDragActive) {
      setIsDragActive(true);
    }
    setDragPos({ x: e.clientX, y: e.clientY });
    if (active) {
      const hitY =
        dragOriginRef.current.pointerType === 'touch'
          ? e.clientY - 34
          : e.clientY;
      setDragOverSq(clientToSquare(e.clientX, hitY));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary) return;
    if (e.button === 2 && rightClickStart.current) {
      const endSq = clientToSquare(e.clientX, e.clientY);
      const startSq = rightClickStart.current;
      rightClickStart.current = null;
      if (!endSq) return;

      if (endSq === startSq) {
        setHighlightedSquares((prev) => {
          const next = new Set(prev);
          if (next.has(endSq)) next.delete(endSq);
          else next.add(endSq);
          return next;
        });
      } else {
        setCustomArrows((prev) => {
          const exists = prev.some(
            (a) => a.from === startSq && a.to === endSq,
          );
          if (exists) {
            return prev.filter((a) => !(a.from === startSq && a.to === endSq));
          }
          return [...prev, { from: startSq, to: endSq, color: '#e6912c' }];
        });
      }
      return;
    }

    if (!draggingFrom) return;
    const origin = dragOriginRef.current;
    const wasDragging = isDragActive;
    const hitY = origin?.pointerType === 'touch' && wasDragging ? e.clientY - 34 : e.clientY;
    const dropSq = clientToSquare(e.clientX, hitY);
    const fromSq = draggingFrom;
    resetDragState();

    if (wasDragging && dropSq && dropSq !== fromSq) {
      tryMove(fromSq, dropSq);
    } else if (!wasDragging && origin?.wasAlreadySelected && dropSq === fromSq) {
      setSelectedSquare(null);
    }
  };

  const handlePointerCancel = () => {
    rightClickStart.current = null;
    resetDragState();
  };

  const draggingPiece = draggingFrom ? chess.get(draggingFrom as Square) : null;

  const renderArrow = (
    from: string,
    to: string,
    color: string,
    opacity: number,
    key: string,
  ) => {
    const start = squareToCoords(from, flipped);
    const end = squareToCoords(to, flipped);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) return null;

    const ux = dx / len;
    const uy = dy / len;
    const headLen = 30;
    const headWidth = 22;
    const shaftWidth = 14;

    const sx = start.x + ux * 16;
    const sy = start.y + uy * 16;
    const ex = end.x - ux * 12;
    const ey = end.y - uy * 12;
    const bx = ex - ux * headLen;
    const by = ey - uy * headLen;

    const px = -uy;
    const py = ux;

    const points = [
      `${sx + px * (shaftWidth / 2)},${sy + py * (shaftWidth / 2)}`,
      `${bx + px * (shaftWidth / 2)},${by + py * (shaftWidth / 2)}`,
      `${bx + px * headWidth},${by + py * headWidth}`,
      `${ex},${ey}`,
      `${bx - px * headWidth},${by - py * headWidth}`,
      `${bx - px * (shaftWidth / 2)},${by - py * (shaftWidth / 2)}`,
      `${sx - px * (shaftWidth / 2)},${sy - py * (shaftWidth / 2)}`,
    ].join(' ');

    return (
      <polygon
        key={key}
        points={points}
        fill={color}
        fillOpacity={opacity}
      />
    );
  };

  return (
    <div
      ref={boardRef}
      onContextMenu={(e) => e.preventDefault()}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      className={`relative aspect-square w-full select-none rounded-[4px] overflow-hidden shadow-[0_16px_40px_rgba(0,0,0,0.55)] ring-1 ring-[#ede6d6]/15 ${
        interactive ? 'touch-none' : 'touch-pan-y'
      }`}
    >
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {displayRows.map((rank, rIdx) =>
          displayCols.map((file, cIdx) => {
            const sq = `${file}${rank}`;
            const origRankIdx = RANKS.indexOf(rank);
            const origFileIdx = FILES.indexOf(file);
            const isLight = (origRankIdx + origFileIdx) % 2 === 0;
            const piece = boardMatrix[origRankIdx][origFileIdx];

            const isLastMoveSq =
              lastMove && (lastMove.from === sq || lastMove.to === sq);
            const isSelected = selectedSquare === sq;
            const isCheck = inCheckSquare === sq;
            const isHintSquare = hintSquare === sq;
            const isThreatSquare =
              Boolean(threatSquares?.includes(sq)) && !isHintSquare;
            const isRightHighlighted = highlightedSquares.has(sq);
            const isLegal = legalTargets.has(sq);
            const isCaptureTarget = legalTargets.get(sq) === true;

            const bg = isLastMoveSq || isSelected
              ? isLight
                ? colors.highlightLight
                : colors.highlightDark
              : isLight
                ? colors.light
                : colors.dark;

            const coordColor = isLight ? colors.dark : colors.light;
            const showRank = cIdx === 0;
            const showFile = rIdx === 7;
            const showBadge =
              lastMove?.to === sq && classification != null;

            return (
              <div
                key={sq}
                onPointerDown={(e) => handlePointerDown(e, sq)}
                className="relative flex items-center justify-center cursor-pointer"
                style={{ backgroundColor: bg }}
              >
                {isRightHighlighted && (
                  <div className="absolute inset-0 bg-[#eb6150]/65 pointer-events-none" />
                )}

                {isCheck && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(235,45,45,0.92) 0%, rgba(200,20,20,0.65) 55%, rgba(200,20,20,0) 78%)',
                    }}
                  />
                )}

                {isHintSquare && (
                  <div className="absolute inset-0 ring-inset ring-4 ring-[#eab308] bg-[#eab308]/25 animate-pulse pointer-events-none z-20" />
                )}

                {isDragActive && dragOverSq === sq && sq !== draggingFrom && (
                  <div className="absolute inset-0 ring-inset ring-[3px] ring-[#c9964a]/85 pointer-events-none z-25" />
                )}

                {isThreatSquare && (
                  <>
                    <div className="absolute inset-0 ring-inset ring-[3px] ring-[#c85a4a]/80 pointer-events-none z-20" />
                    <span
                      title="Undefended or vulnerable piece"
                      className="absolute bottom-0.5 left-0.5 w-3.5 h-3.5 rounded-full bg-[#c85a4a] text-[#ede6d6] text-[9px] font-bold leading-none flex items-center justify-center shadow pointer-events-none z-30"
                    >
                      !
                    </span>
                  </>
                )}

                {showRank && (
                  <span
                    className="absolute top-0.5 left-1 font-mono text-[10px] font-medium leading-none pointer-events-none"
                    style={{ color: coordColor }}
                  >
                    {rank}
                  </span>
                )}

                {showFile && (
                  <span
                    className="absolute bottom-0.5 right-1 font-mono text-[10px] font-medium leading-none pointer-events-none"
                    style={{ color: coordColor }}
                  >
                    {file}
                  </span>
                )}

                {piece && !(isDragActive && draggingFrom === sq && dragPos) && (
                  <div className="w-[84%] h-[84%] z-10 pointer-events-none transition-transform duration-100">
                    <ChessPiece
                      color={piece.color}
                      type={piece.type as PieceType}
                    />
                  </div>
                )}

                {isLegal && !isCaptureTarget && (
                  <div className="absolute w-[28%] h-[28%] rounded-full bg-black/22 z-20 pointer-events-none" />
                )}

                {isLegal && isCaptureTarget && (
                  <div className="absolute inset-[6%] rounded-full border-[5px] border-black/22 z-20 pointer-events-none" />
                )}

                {showBadge && classification && (
                  <div className="absolute top-0.5 right-0.5 z-30 pointer-events-none">
                    <ClassificationBadge
                      classification={classification}
                      size="sm"
                      className="ring-2 ring-[#12100e]"
                    />
                  </div>
                )}
              </div>
            );
          }),
        )}
      </div>

      {/* SVG Arrows Overlay */}
      <svg
        viewBox="0 0 800 800"
        className="absolute inset-0 w-full h-full pointer-events-none z-25"
      >
        {bestMoveArrow &&
          renderArrow(
            bestMoveArrow.from,
            bestMoveArrow.to,
            '#7fa36b',
            0.88,
            'best-move',
          )}
        {previewArrow &&
          renderArrow(
            previewArrow.from,
            previewArrow.to,
            '#c9964a',
            0.85,
            'preview-move',
          )}
        {threatArrow &&
          renderArrow(
            threatArrow.from,
            threatArrow.to,
            '#c85a4a',
            0.72,
            'threat-move',
          )}
        {customArrows.map((a, i) =>
          renderArrow(
            a.from,
            a.to,
            a.color ?? '#e6912c',
            0.8,
            `custom-${i}`,
          ),
        )}
      </svg>

      {/* Dragged floating piece */}
      {isDragActive && draggingFrom && dragPos && draggingPiece && (
        <div
          className="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-1/2 w-16 h-16"
          style={{
            left: dragPos.x,
            top: dragPos.y - (isTouchDrag ? 40 : 0),
          }}
        >
          <ChessPiece
            color={draggingPiece.color}
            type={draggingPiece.type as PieceType}
          />
        </div>
      )}

      {/* Pawn Promotion Picker */}
      {pendingPromotion && (
        <div
          className="absolute inset-0 z-40 bg-black/60 flex items-center justify-center p-3"
          onClick={() => setPendingPromotion(null)}
        >
          <div
            className="bg-[#161311] border border-[#ede6d6]/15 rounded-md p-3 shadow-2xl flex flex-col items-stretch gap-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2">
              {(['q', 'r', 'b', 'n'] as PieceType[]).map((promo) => {
                const labels: Record<string, string> = {
                  q: 'Queen',
                  r: 'Rook',
                  b: 'Bishop',
                  n: 'Knight',
                };
                return (
                  <button
                    key={promo}
                    type="button"
                    aria-label={`Promote to ${labels[promo]}`}
                    onClick={() => {
                      onUserMove?.(
                        pendingPromotion.from,
                        pendingPromotion.to,
                        promo,
                      );
                      setPendingPromotion(null);
                    }}
                    className="w-14 h-14 rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] border border-[#ede6d6]/12 p-2 cursor-pointer transition active:scale-95"
                  >
                    <ChessPiece color={pendingPromotion.color} type={promo} />
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setPendingPromotion(null)}
              className="w-full min-h-[44px] rounded-[4px] bg-[#1c1815] hover:bg-[#25201b] border border-[#ede6d6]/[0.08] text-xs font-medium text-[#a89f91] hover:text-[#ede6d6] cursor-pointer transition"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
