// Mirror HeadlampVS and lampProject in Headlamps.hlsli. A zero half
// length marks an unused slot in trafficLighting. The atlas is still
// cleared as a whole, including the tiles of cars that left the race.
export function lampView(frame, index) {
    const offset = 160 + Math.floor(index / 2) * 16;
    const nose = frame[offset + 4];
    if (!nose) return null;
    const hand = index % 2 === 0 ? -1 : 1;
    const forwardX = frame[offset + 2];
    const forwardZ = frame[offset + 3];
    const steering = frame[offset + 11];
    const mountX = frame[offset + 12] * hand;
    const mountY = frame[offset + 13] + frame[offset + 14] * hand;
    const slope = frame[offset + 15] - .15;

    // Vehicle bounds are symmetric around the mesh origin. Project the
    // full box and add a small margin for float rounding in world space.
    return (box, x, y, z) => {
        const dx = x - frame[offset];
        const dz = z - frame[offset + 1];
        const reach = dx * forwardX + dz * forwardZ - nose;
        const depthRadius = box.maxX * Math.abs(forwardX) + box.maxZ * Math.abs(forwardZ);
        const far = reach + depthRadius;
        if (far < .17) return false;
        const side = dz * forwardX - dx * forwardZ - mountX - reach * steering;
        const sideRadius = box.maxX * Math.abs(forwardZ) + box.maxZ * Math.abs(forwardX);
        if (Math.abs(side) > .58 * far + sideRadius + Math.abs(steering) * depthRadius + .01) return false;
        const height = y - mountY - reach * slope;
        return Math.abs(height) <= .28 * far + box.maxY + Math.abs(slope) * depthRadius + .01;
    };
}
