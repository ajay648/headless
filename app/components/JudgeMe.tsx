import {useEffect} from 'react';

declare global {
  interface Window {
    jdgm?: {
      initializeWidgets?: () => void;
    };
  }
}

export function JudgeMePreviewBadge({
  productId,
  className = '',
}: {
  productId: string;
  className?: string;
}) {
  const judgeMeId = toJudgeMeProductId(productId);

  useJudgeMeRefresh(judgeMeId);

  if (!judgeMeId) return null;

  return (
    <div
      className={`jdgm-widget jdgm-preview-badge ${className}`.trim()}
      data-id={judgeMeId}
    />
  );
}

export function JudgeMeReviewWidget({
  productId,
  productTitle,
  className = '',
}: {
  productId: string;
  productTitle: string;
  className?: string;
}) {
  const judgeMeId = toJudgeMeProductId(productId);

  useJudgeMeRefresh(judgeMeId);

  if (!judgeMeId) return null;

  return (
    <div className={className}>
      <div style={{clear: 'both'}} />
      <div
        id="judgeme_product_reviews"
        className="jdgm-widget jdgm-review-widget jdgm-outside-widget"
        data-id={judgeMeId}
        data-product-title={productTitle}
      />
    </div>
  );
}

function useJudgeMeRefresh(productId: string | null) {
  useEffect(() => {
    if (!productId) return;

    const initialize = () => {
      window.jdgm?.initializeWidgets?.();
    };

    initialize();
    const timeoutId = window.setTimeout(initialize, 400);

    return () => window.clearTimeout(timeoutId);
  }, [productId]);
}

function toJudgeMeProductId(productId: string) {
  const segments = productId.split('/');
  return segments[segments.length - 1] || null;
}
