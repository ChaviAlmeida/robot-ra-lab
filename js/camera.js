export function createCamera(video, onError) {
    let stream;
    let generation = 0;

    function stop() {
        generation++;
        stream?.getTracks().forEach(track => track.stop());
        stream = undefined;
        video.srcObject = null;
    }

    async function start() {
        stop();
        const request = generation;
        try {
            if (!navigator.mediaDevices?.getUserMedia) {
                throw new Error('La cámara requiere un navegador compatible y HTTPS o localhost.');
            }
            const input = await navigator.mediaDevices.getUserMedia({
                audio: false,
                video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } },
            });
            if (request !== generation) {
                input.getTracks().forEach(track => track.stop());
                return false;
            }
            stream = input;
            for (const track of stream.getVideoTracks()) {
                track.addEventListener('ended', () => {
                    if (request === generation) onError('Cámara desconectada');
                });
            }
            video.srcObject = stream;
            await video.play();
            return request === generation;
        } catch (error) {
            if (request === generation) onError(error.message);
            return false;
        }
    }

    video.addEventListener('error', () => {
        if (stream) onError('Error de reproducción de cámara');
    });
    return { start, stop };
}
