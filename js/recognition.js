import { byMarker, dictionaryName } from './cards.mjs';

export function createDetector() {
    if (!globalThis.AR?.Detector) throw new Error('Biblioteca ArUco no disponible');
    return new globalThis.AR.Detector({ dictionaryName, maxHammingDistance: 2 });
}

export function readMarkers(detector, image) {
    return detector.detect(image).map(({ id }) => byMarker.get(id)).filter(Boolean);
}

export function createRecognition(video, onFrame, onError) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    let request = null;

    function stop() {
        if (request !== null) video.cancelVideoFrameCallback(request);
        request = null;
    }

    function start() {
        stop();
        const detector = createDetector();
        if (!context || !video.requestVideoFrameCallback) {
            throw new Error('El navegador no permite analizar fotogramas de cámara');
        }
        let lastAnalysis = -Infinity;
        function scan(time) {
            request = null;
            try {
                if (time - lastAnalysis >= 45 && video.videoWidth && video.videoHeight) {
                    lastAnalysis = time;
                    const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
                    canvas.width = Math.round(video.videoWidth * scale);
                    canvas.height = Math.round(video.videoHeight * scale);
                    context.drawImage(video, 0, 0, canvas.width, canvas.height);
                    onFrame(readMarkers(detector, context.getImageData(0, 0, canvas.width, canvas.height)));
                }
                request = video.requestVideoFrameCallback(scan);
            } catch (error) {
                onError(error.message);
            }
        }
        request = video.requestVideoFrameCallback(scan);
    }
    return { start, stop };
}
