import path from "node:path";

export const toPosixPath = (filePath: string) => filePath.split(path.sep).join("/");

export function isPathEndingWith(filePath: string, pathSuffix: string): boolean {
    const posixPath = toPosixPath(filePath);
    return posixPath === pathSuffix || posixPath.endsWith(`/${pathSuffix}`);
}

function commonSegmentCount(left: string[], right: string[]): number {
    let count = 0;

    while (count < left.length && count < right.length && left[count] === right[count]) {
        count += 1;
    }

    return count;
}

export function preferNearestFiles(files: string[], fileName: string): string[] {
    if (files.length <= 1) {
        return files;
    }

    const ownSegments = toPosixPath(path.dirname(fileName)).split("/");
    let bestCount = -1;
    let nearest: string[] = [];

    for (const file of files) {
        const count = commonSegmentCount(ownSegments, toPosixPath(file).split("/"));
        if (count > bestCount) {
            bestCount = count;
            nearest = [file];
        } else if (count === bestCount) {
            nearest.push(file);
        }
    }

    return nearest;
}
