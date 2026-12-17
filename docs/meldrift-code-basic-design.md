# Meldrift Code 기본설계서 (초안)

- **버전**: Draft 0.12 (2026-12-14 코드 캔버스 관계선이 선택한 카드와 다른 선을 피해 가는 경로, 한 카드의 같은 변으로 함께 드나드는 선은 두 카드 사이 가운데에서 갈라지게 합침)
- **작성일**: 2026-12-10
- **형태**: VS Code 확장 (Custom Editor + Webview)
- **대상 언어**: TypeScript·JavaScript(React 포함)부터 시작해 Java, C#, Python 순으로 확대

---

## 1. 검토 결론

구현할 수 있다. 필요한 기능은 VS Code 공식 확장 API와 구문 파서로 모두 해결된다. TS/JS는 TypeScript 구문 파서, Java·C#·Python은 tree-sitter 구문 파서(WASM)를 쓴다.

| 요구사항 | 구현 수단 | 판단 |
| --- | --- | --- |
| 캔버스 + 오른쪽 코드 | 캔버스는 `CustomTextEditorProvider`의 웹뷰(React)다. 오른쪽 코드는 같은 문서를 옆 편집기 그룹에 연 VS Code 기본 편집기(소스 편집기)다 | 가능 |
| 소스 파일 1개 = 캔버스 1개, 함수·메서드·useEffect·상태·props·상수·엔티티 = 카드 | 확장 호스트에서 TypeScript 구문 파서(`ts.createSourceFile`, 타입 검사 없음)로 나눈다 | 가능 (측정함) |
| import 대상과 이 파일을 import하는 소스 = 외부연결 카드, 누르면 그 소스로 이동 | 파일의 import 목록 + 워크스페이스 import 색인(`ts.preProcessFile` + `ts.resolveModuleName`). 이동은 `vscode.openWith` | 가능 (측정함) |
| 오브젝트 간 관계 표시 | 파일 안은 구문 트리의 식별자 참조로, 파일 밖은 import 색인으로 계산한다 | 가능 |
| 코드 편집 | 소스 편집기에서 한다. 정의 이동·참조 찾기·검색·자동완성·이름 바꾸기·확장 기능을 VS Code 그대로 쓴다 | 가능 |
| 카드 ↔ 소스 추적 | 카드를 누르면 소스 편집기가 그 범위로 이동해 강조한다(`revealRange`, `TextEditorDecorationType`). 소스 편집기의 커서가 있는 카드를 캔버스에서 선택한다(`onDidChangeTextEditorSelection`) | 가능 |
| Java·C#·Python에도 같은 캔버스 | tree-sitter(`web-tree-sitter` + 언어별 문법 wasm)로 분해한다. 파일 밖 연결은 경로 규칙(Java·Python)과 타입 선언 색인(C#)으로 찾는다([9.2](#92-tree-sitter-공통-기반)) | 가능 (측정함) |

웹뷰 안에는 VS Code 편집기를 넣을 수 없다(그런 API가 없다). 처음에는 웹뷰 안에 CodeMirror 블록 편집기를 두었으나 정의 이동·검색·확장 기능을 쓸 수 없어서, 2026-12-12에 코드를 옆 편집기 그룹의 기본 편집기로 보여주는 방식으로 바꿨다. 웹뷰의 배경·글꼴·UI 색은 `--vscode-*` CSS 변수로 테마를 따른다.

### 1.1 확인한 것과 추정

측정 방법: TypeScript 5.9.3 언어 서비스를 Node에서 직접 호출했다. 대상은 Meldrift 레포다.

| 항목 | 결과 | 구분 |
| --- | --- | --- |
| 오브젝트 분해 속도 | `BoardWorkspace.tsx`(1,223줄) 파싱 평균 2.4ms | 확인 |
| `BoardWorkspace.tsx` 오브젝트 수 | 함수 23개, 상태(훅 반환값) 44개, 엔티티 2개, import 문 62개, 이 파일을 import하는 파일 4개 | 확인 |
| 최상위 함수만 카드로 만들 때 | `BoardWorkspace`가 1,130줄짜리 카드 1장이 된다. 그래서 컴포넌트·훅은 프레임으로, 그 안의 핸들러·상태는 카드로 만들어야 한다 | 확인 |
| DocumentSymbol(아웃라인)만으로 분해할 때 | TS 내비게이션 트리는 `const f = () => {}`를 const로, 클래스 속성 화살표 함수를 property로 분류하고, 자식을 이름순으로 돌려준다. 그래서 TS/JS는 직접 파싱한다 | 확인 |
| 블록 범위 | 메서드 범위에 데코레이터는 들어가지만 앞의 JSDoc은 빠진다. 선행 주석은 파서에서 붙인다 | 확인 |
| 호출 관계 (Call Hierarchy) | 함수 선언, 화살표 함수 변수, 메서드, 클래스 속성 화살표 함수 모두 호출·피호출이 추출된다 | 확인 (TS 5.9 언어 서비스) |
| 워크스페이스 import 색인 | 파일 972개, 내부 import 1,863건을 726ms에 색인했다(tsconfig 8개). `BoardWorkspace.tsx`를 import하는 4개 파일을 정확히 찾았다. 미해결 import는 122건이다 | 확인 |
| 미해결 122건이 무엇인지 | CSS·자산 import나 설정되지 않은 별칭 경로로 보인다 | 추정 |
| VS Code 1.150 내장 TS에서 `vscode.provideOutgoingCalls`가 같은 결과를 내는지 | Java·C#·Python을 tree-sitter로 분해하기로 해서 대체 경로가 필요 없어졌다 | 확인 안 함 (불필요) |
| 트랙패드 핀치(`ctrlKey` wheel)가 웹뷰까지 들어오는지 | | PoC 확인 |
| tree-sitter 문법 wasm | `tree-sitter-java` 0.23.5(415 kB), `tree-sitter-c-sharp` 0.24.0(7.25 MB), `tree-sitter-python` 0.25.0(458 kB) 패키지 루트에 wasm이 들어 있다 | 확인 (npm 패키지 파일 목록) |
| `web-tree-sitter` 0.27이 위 wasm을 불러오는지 | Java(ABI 14), C#·Python(ABI 15) 모두 불러온다 | 확인 (Node) |
| tree-sitter 노드 위치(`startIndex`)가 JS 문자열 오프셋(UTF-16)과 같은 단위인지 | 같다. 한글 주석이 있는 파일에서도 변환 없이 맞는다 | 확인 (Node) |
| esbuild CJS 번들에서 `web-tree-sitter`가 동작하는지 | 기본(ESM) 빌드는 `import.meta.url`을 써서 CJS 번들에서 깨진다. `.cjs` 빌드로 별칭을 걸면 동작한다 | 확인 (Node) |
| 실제 소스 분해 속도 (파일당 분해·관계·export 합계, wasm은 Node에서 실행) | JDK `java.base` 737개 평균 3.3ms(최대 `ConcurrentHashMap.java` 6,383줄 65ms), Python 3.13 표준 라이브러리 571개 평균 5.3ms(최대 `_pydecimal.py` 6,340줄 69ms), C# MediatR·eShop 581개 평균 1ms 미만 | 확인 (Node) |
| 실제 소스 색인 시간 (파일 읽기 제외) | JDK `java.base` 737개 1.6초, Python 표준 라이브러리 571개 0.9초, eShop 497개 0.3초 | 확인 (Node) |
| 위 실제 소스의 카드 키 중복·범위 오류·끊긴 관계 | 0건. Python export 160건은 대상 카드가 없다(`globals().update`, `from _codecs import *`, 모듈 `__getattr__`처럼 실행해야 알 수 있는 정의) | 확인 (Node) |
| VS Code 확장 호스트에서 위와 같은 속도인지 | 같은 Node·wasm이라 비슷할 것이다 | 추정 |

---

## 2. 해석과 범위

| Meldrift | Meldrift Code |
| --- | --- |
| Markdown 파일 1개 → 보드 1개 | 소스 파일 1개 → 캔버스 1개 |
| 헤딩 섹션 → 메모 카드 | 함수·메서드·useEffect·상태·props·상수·엔티티 → 카드 |
| 표·이미지·Mermaid 카드 | 외부연결 카드 (import 대상 / 이 파일을 import하는 소스) |
| 75px 코너 연결 (거리로 판정) | 관계선 (호출·읽기·쓰기·타입·import·export·useEffect 발동). 거리와 무관하게 코드 구조로 자동 연결 |
| 선형 Markdown 편집기 | 옆 편집기 그룹의 VS Code 기본 편집기 (전체 코드) |
| 메모 블록을 누르면 그 블록만 편집 | 카드를 누르면 편집기가 그 코드로 이동해 강조 |
| 초안 → `Apply` → 보드 | 편집기에서 고침 → 캔버스 자동 갱신 → `Cmd+S` 저장 |
| SQLite·IndexedDB | 카드 좌표만 따로 저장 (코드는 파일이 원본) |

v1에 넣지 않는 것: 캔버스에서 코드 생성·삭제(코드는 소스 편집기에서만 고친다), 블록 순서 바꾸기, 드로잉, 협업, AI, 여러 파일을 한 캔버스에 놓기.

---

## 3. 화면 구조

```text
┌ 편집기 그룹 1: BoardWorkspace.tsx — Meldrift Code ────────────────────┐┌ 편집기 그룹 2: BoardWorkspace.tsx ──────┐
│ ┌ Import ─────┐  ┌ Internal ──────────────┐  ┌ Export ──────────────┐ ││  60   const [menuOpen, setMenuOpen] … │
│ │ [↗ react]   │  │ {BoardWorkspaceProps}  │  │ [export default    ] │ ││  61                                    │
│ │ [↗ ./Board  │  │ ┌ BoardWorkspace ────┐ │  │ [ BoardWorkspace   ] │ ││▌ 62   const applyContent = (…) => {   │ ← 선택한 카드의 범위 강조
│ │  SplitLayout│  │ │ (menuOpen) ...     │ │  │      [↗ page.tsx]    │ ││▌ 63       …                            │
│ │ [↗ ...]     │  │ │ [applyContent] ... │ │  │      [↗ App.tsx]     │ ││▌ 64   };                               │
│ └─────────────┘  │ └────────────────────┘ │  └──────────────────────┘ ││  65                                    │
│                  └────────────────────────┘                    [줌]  ││  (VS Code 기본 편집기: 검색·정의 이동 │
│                                                                      ││   ·참조 찾기·확장 기능 그대로)          │
└──────────────────────────────────────────────────────────────────────┘└────────────────────────────────────────┘
  관계선 방향(쓰는 쪽 → 쓰이는 쪽): importer → export 카드 → Internal 카드 → import 카드
```

- 캔버스는 Import · Internal · Export 3개 영역으로 나뉜다. Internal은 이 파일에서 작성한 코드, Import는 들어오는 것, Export는 나가는 것과 가져가는 파일이다([6장](#6-캔버스)).
- 여는 방법: 탐색기 우클릭 `Open With… > Meldrift Code`, 명령 `Meldrift Code: Open Canvas`, 편집기 제목줄 버튼. `customEditors`의 `priority`를 `"option"`으로 두어 기본 텍스트 편집기를 대체하지 않는다.
- 캔버스를 열면 옆 편집기 그룹에 같은 파일의 기본 편집기(소스 편집기)를 연다. 이미 보이면 새로 열지 않는다. 소스 편집기를 닫았으면 카드를 누를 때 다시 연다.
- 캔버스와 소스 편집기는 같은 TextDocument를 본다. 편집은 소스 편집기에서 하고, 캔버스는 바로 따라 바뀐다.
- 두 그룹의 폭은 VS Code의 편집기 그룹 분할로 조절한다.

---

## 4. 오브젝트 모델

### 4.1 종류

| 종류 | 대상 (TS/JS·React) | 카드 표시 | 소스 범위 (이동·강조) |
| --- | --- | --- | --- |
| 프레임 | 클래스, 안에 카드가 생기는 최상위 함수(React 컴포넌트·커스텀 훅) | 이름 라벨이 붙은 테두리, 안에 카드 | 프레임 전체 범위 (선택 표시용) |
| 함수 | 함수 선언, 메서드·생성자·getter/setter, 함수 값 변수(`const f = () => {}`, `function` 식), `useCallback`·`memo`·`forwardRef`로 감싼 함수, 함수 값 클래스 속성 | 이름 | 선언 전체 (앞 주석·데코레이터·`export` 포함) |
| useEffect | 프레임 안의 `useEffect`·`useLayoutEffect` 문장 | `useEffect` 배지 + 의존성 이름 (예: `menuOpen, zoom`, `mount`, `every render`) | 문장 전체 (앞 주석 포함) |
| return | 프레임 안의 `return` 문 (중첩 함수 안은 제외, `return null`·값 없는 `return`은 제외). 같은 프레임에 여러 개면 `return#2`처럼 붙는다 | `return` 배지 + 돌려주는 것 목록: 루트 JSX 태그, 컴포넌트 태그(대문자·`a.B`), 렌더 중 바로 부르는 함수(`fn()`), 객체·배열로 돌려주는 이름. 12줄을 넘으면 `+N more` | 문장 전체 |
| 상태 | 프레임 안의 훅 호출 결과(`useState`·`useReducer`·`useRef`·`useMemo`·`useContext`·커스텀 훅), 클래스 필드, 최상위 `let`, 최상위 `createContext` | 이름. `[menuOpen, setMenuOpen]`은 `menuOpen`, 객체 분해는 훅 이름 | 선언문 |
| props | 프레임(컴포넌트·훅·함수 프레임)의 매개변수. 객체 분해면 이름마다 1장 | 이름 | 매개변수 범위 (프레임 블록 안) |
| 상수 | 다른 종류에 들지 않는 최상위 `const` (값·객체·배열·정규식 등) | 이름 | 선언문 |
| 엔티티 | `type`, `interface`, `enum`, zod 스키마(`z.`로 시작하는 최상위 `const`) | 이름 | 선언 전체 |
| import | import 문 1개 = 모듈 1개. 외부 패키지도 묶지 않고 모듈마다 1장 | 모듈 이름(`./BoardSplitLayout`, `react`) + ↗ | import 문 |
| importer | 이 파일을 import하는 다른 파일 | 파일 이름 + ↗ | 없음 (다른 파일). 강조만 지운다 |
| export | 이 파일이 내보내는 이름 1개 = 1장(`export function A`, `export { a as b }`, `export default …`, `export * from "./x"`). 코드 블록이 아니라 importer 카드처럼 계산해서 만드는 카드다 | `export`·`export default`·`export *` 배지 + 내보내는 이름. default는 정의 카드 이름(`memo(FrameCard)`면 `FrameCard`, 못 찾으면 `default`), `*`는 모듈 지정자 | 정의 카드의 범위 |

표는 TS/JS 기준이다. Java·C#·Python은 새 종류를 만들지 않고 이 종류에 대응시킨다([9.3](#93-java)~[9.5](#95-python)). useEffect·return·props 카드는 TS/JS(React)에만 있다.

규칙:

- 카드는 종류에 따라 3개 영역 중 하나에 속한다. import 카드는 Import, export·importer 카드는 Export, 나머지(이 파일에서 작성한 코드)는 Internal이다.
- 모든 카드는 이름 앞에 종류 배지를 붙인다. 배지는 `detail` 값이다(`function`, `useCallback`, `method`, `useState`, `useRef`, 커스텀 훅 이름, `prop`, `const`, `type`, `zod`, `import`, `re-export`, `return`, importer는 `imported by`). export 카드가 가리키는 Internal 카드에는 초록색 `export` 배지를 하나 더 붙인다. 프레임 라벨도 같다. import 카드는 `re-export` 배지로 대신한다.
- 객체 분해한 훅 결과(`const { zoom } = useZoom()`)는 배지가 훅 이름이므로 라벨에 분해한 이름을 보여준다(`{ zoom }`).
- return 카드는 이미 프레임인 함수에만 만든다. 카드가 없는 함수는 그 자체가 함수 카드라 return 안의 참조도 그 카드의 관계로 잡힌다.
- 카드는 두 단계까지만 만든다(프레임 → 카드). 카드 안에 다시 중첩된 함수(콜백, 지역 함수)는 그 카드의 블록에 포함되고 카드가 되지 않는다.
- 클래스는 항상 프레임이다. 최상위 함수는 안에 함수·useEffect·상태 카드가 1개 이상 있으면 프레임, 없으면 함수 카드다. 예: `useBoardScroll`은 프레임, `isEditableTarget`은 카드. props 카드는 프레임에만 생긴다.
- 최상위 변수 선언은 모두 카드가 된다. 판정 순서: 함수 값 → 함수, zod 스키마 → 엔티티, `let`·`createContext` → 상태, 나머지 → 상수.
- 프레임 안의 일반 `const`(훅이 아닌 파생 값, 예: `const canEditCard = ...`)는 카드로 만들지 않고 빈칸에 남긴다([15장](#15-결정-사항)).
- TS 오버로드 선언은 구현부와 한 블록으로 묶는다.

**useEffect 발동 표시**: 의존성 배열 `[menuOpen, zoom]`의 각 이름이 가리키는 카드에서 useEffect 카드로 `trigger` 관계선을 긋는다. "이 오브젝트가 바뀌면 이 effect가 실행된다"는 뜻이다.

- 배열이 `[]`이면 카드에 "mount" 표시, 배열이 없으면 "every render" 표시를 붙인다.
- `obj.field`·`obj?.field` 같은 멤버 경로는 맨 앞 이름(`obj`)의 카드로 잇는다. setter처럼 훅이 돌려준 다른 이름(`setMenuOpen`)은 그 훅의 상태 카드(`menuOpen`)로 잇는다.
- 카드가 없는 이름(프레임 안 파생 값 등)은 useEffect 카드 툴팁에 목록으로 보여준다.
- Meldrift 측정: `BoardWorkspace.tsx`의 useEffect 5개 의존성 16개 중 3개, `useBoardScroll.ts`는 3개 모두가 훅 매개변수였다. 그래서 props를 카드로 만든다.

**카드가 없는 코드**: 프레임 안의 일반 `const`, `"use client"`, `export default X` 같은 최상위 문장 등이다. 소스 편집기의 커서가 여기 있으면 감싸는 프레임을 선택하고, 감싸는 프레임이 없으면 선택을 바꾸지 않는다.

### 4.2 데이터 구조 (`src/shared/code-objects.ts`)

```ts
type TextRange = {
    start: number;
    end: number;
};

type CodeObjectKind = "frame" | "function" | "effect" | "state" | "prop" | "constant" | "entity" | "import" | "return";

type CodeObject = {
    key: string;
    kind: CodeObjectKind;
    detail: string;
    name: string;
    frameKey: string | null;
    range: TextRange;
    nameRange: TextRange;
    aliases: string[];
    effectDeps: EffectDeps | null;
    importTarget: ImportTarget | null;
    returnItems: string[] | null;
};

type EffectDeps =
    | { type: "list"; names: string[] }
    | { type: "mount" }
    | { type: "everyRender" };

type ImportTarget = {
    specifier: string;
    uris: string[];
    names: string[];
    external: boolean;
};

type CodeExport = {
    key: string;
    name: string;
    detail: string;
    label: string;
    targetKey: string | null;
};

type ImporterLink = {
    key: string;
    uri: string;
    label: string;
    names: string[];
    targets: string[];
};

type CodeRelation = {
    from: string;
    to: string;
    kind: "call" | "read" | "write" | "type" | "import" | "trigger" | "export";
};

type CodeModel = {
    objects: CodeObject[];
    exports: CodeExport[];
    relations: CodeRelation[];
};
```

- `CodeExport.name`은 importer가 가져갈 때 쓰는 이름(`default`, `*` 포함), `label`은 카드에 보이는 이름이다. `targetKey`는 그 이름이 가리키는 이 파일의 카드이고(다시 내보내기면 import 카드), 찾지 못하면 `null`이다.
- 카드의 `export` 배지는 `exports`의 `targetKey`로 계산한다. 오브젝트에 따로 저장하지 않는다.
- `ImporterLink.names`는 importer 파일이 가져가는 이름, `targets`는 그 이름의 export 카드 키다.
- `ImportTarget.uris`는 대상 파일 목록이다. TS·Python은 보통 1개지만, Java 와일드카드 import와 C# `using`은 실제로 쓰는 타입마다 파일이 있어 여러 개일 수 있다. 비어 있으면 이동할 수 없다.

- `detail`은 `class`·`component`·`hook`·`method`·`useState`·`useLayoutEffect`·`interface`·`zod` 같은 세부 종류다. 카드 아이콘과 툴팁에만 쓴다.
- `aliases`는 같은 카드를 가리키는 다른 이름이다. `[menuOpen, setMenuOpen] = useState()`의 상태 카드는 이름이 `menuOpen`, 별칭이 `setMenuOpen`이다. 객체 분해한 훅 결과는 분해한 이름 전부가 별칭이다.
- `range`는 문서 오프셋이다. 소스 편집기의 강조 범위다. `nameRange`는 이름 위치이고, 카드를 누르면 커서를 여기에 놓는다. `vscode.Range` 변환은 확장 호스트에서만 한다.

### 4.3 키 규칙

- 이름 경로를 쓴다: `BoardWorkspace.menuOpen`, `Store.increment`, 최상위는 `topLevel`.
- import는 `import:<모듈 지정자>`, importer는 `importer:<워크스페이스 기준 상대 경로>`, export는 `export:<내보내는 이름>`(`export:default`, `export:*`). Java·C#·Python의 지정자는 [9.3](#93-java)~[9.5](#95-python)를 따른다(`import:com.foo.Bar`, `import:System.Linq`, `import:.utils`).
- 같은 이름이 겹치면 뒤에 `#2`를 붙인다.
- useEffect는 이름이 없으므로 의존성으로 키를 만든다: `BoardWorkspace.useEffect[menuOpen,zoom]`, 배열이 `[]`이면 `useEffect[]`, 없으면 `useEffect[*]`. 순서 번호 대신 의존성을 쓰는 이유는 사이에 다른 useEffect를 넣어도 키가 바뀌지 않게 하기 위해서다. 의존성을 고치면 키가 바뀌므로 아래 좌표 승계 규칙을 따른다.
- props는 `BoardWorkspace.props.storage`처럼 `props` 경로를 넣어 같은 이름의 상태와 겹치지 않게 한다.
- Java·C#의 메서드·생성자는 오버로드가 흔하므로 매개변수 타입을 붙인다(`Store.add(int,String)`, 생성자는 `Store.Store(int)`). 제네릭 인자는 뺀다(`List<String>` → `List`). 오버로드가 없어도 붙여서, 나중에 오버로드를 추가해도 기존 키가 바뀌지 않게 한다. 카드 라벨에는 같은 이름이 여럿일 때만 타입을 보여준다.
- 이름이 바뀐 오브젝트의 좌표 승계: 본문이 같은(이름과 공백을 빼고 비교) 블록이 있으면 새 키가 좌표·선택을 이어받는다.
- export 카드는 가리키는 정의가 같거나 이름만 바뀌었으면 좌표를 이어받는다. 프레임은 좌표가 없으므로, 정의가 사라진 export와 새로 생긴 정의의 export(같은 배지)를 짝지어 이어받는다.

### 4.4 관계

카드 사이의 연결은 거리로 재지 않는다. Meldrift의 75px 코너 규칙은 쓰지 않고, 각 카드의 export·import·호출 구조만으로 자동 연결한다. 카드를 어디로 옮겨도 연결은 바뀌지 않고, 코드가 바뀌면 연결이 다시 계산된다.

| 관계 | 계산 | 선 |
| --- | --- | --- |
| `call` | 카드 안의 식별자가 다른 함수 카드를 가리킨다. 호출뿐 아니라 `onClick={handleX}` 같은 전달도 포함한다. 클래스는 `this.method`를 본다 | 실선 화살표 |
| `read` / `write` | 카드 안에서 상태·props·상수·zod 스키마 이름을 읽는다 / setter·dispatch를 호출하거나 대입한다 | 읽기 점선 / 쓰기 실선 |
| `type` | 타입 위치에서 엔티티 이름을 쓴다 | 가는 점선 |
| `import` | 카드 안에서 import한 이름을 쓴다 → 그 import 카드 | 외부연결 카드 쪽 |
| `trigger` | useEffect 의존성 배열의 이름이 가리키는 카드 → useEffect 카드 | 주황 실선 화살표 |
| `export` | export 카드 → 그 이름의 정의 카드. `export default memo(X)`처럼 식이면 식 안에서 처음 나오는 이 파일의 카드. 다시 내보내기(`export { a } from "./x"`, import한 이름의 `export { a }`)는 그 import 카드 | 초록 점선 |
| `import` (importer) | importer 카드 → 가져가는 이름의 export 카드. `import * as x`와 `export * from`은 모든 export 카드, 이 파일의 export에 없는 이름은 `export *` 카드 | 회색 점선 |

- 관계선은 쓰는 쪽에서 쓰이는 쪽으로 긋는다. 그래서 영역 사이의 흐름은 importer → export → Internal → import 방향으로 보인다. 기능이 어디서 들어와(import) 어디로 나가는지(export → importer) 선을 따라 읽는다.
- useEffect 카드도 본문의 참조로 다른 관계를 갖는다. effect 안에서 `setMenuOpen(false)`를 부르면 `menuOpen` 상태로 `write` 관계가 생긴다. 의존성 배열 안의 이름은 `read`로 세지 않고 `trigger`로만 센다.

- 관계의 출발점(소유자)은 함수·useEffect·상태·상수·엔티티·return 카드다. 어느 카드에도 속하지 않는 프레임 안 코드(파생 `const`, 훅 호출 문장, 매개변수 기본값 등)의 참조는 프레임 자체에서 출발한다. 프레임에서 자기 안의 카드로 가는 관계는 만들지 않는다.
- 프레임 매개변수의 타입은 그 매개변수의 props 카드에서 출발한다. `({ memos, cards }: LayerProps)`는 `memos`·`cards` 카드가 각각 `LayerProps`로 이어진다. 타입이 객체 리터럴(`{ board: Board; title: string }`)이면 멤버마다 같은 이름의 props 카드에서 출발하고, 분해하지 않은 멤버의 참조는 프레임에서 출발한다.
- JSX의 소문자 태그 이름(`<label>`, `<div>`)은 HTML 태그라 같은 이름의 상태·상수로 잇지 않는다.
- 파일 안 관계는 구문 트리만으로 계산한다. 언어 서버를 기다리지 않고, 분해와 함께 몇 ms 안에 끝난다.
- 카드 안에서 선언된 지역 이름(매개변수·지역 변수)과 같은 이름은 제외해 가림(shadowing)으로 잘못 잇지 않게 한다. `obj.method()`처럼 받는 쪽을 알 수 없는 호출은 잇지 않는다.
- 이름을 찾을 때는 소스에 실제로 선언된 이름과 별칭만 쓴다. 객체 분해 카드의 이름(훅 이름, 최상위는 `value`)은 선언된 이름이 아니므로 찾지 않는다. 그래서 `const { a, b } = useX()`의 `useX()`는 자기 카드가 아니라 `useX` import 카드로 이어진다.
- 파일 밖 관계는 import 색인으로 계산한다([5장](#5-외부연결-카드와-이동)).
- Call Hierarchy(`vscode.prepareCallHierarchy` → `vscode.provideOutgoingCalls`)는 쓰지 않는다. Java·C#·Python도 tree-sitter 구문 트리로 파일 안 관계를 계산한다([9.2](#92-tree-sitter-공통-기반)).

---

## 5. 외부연결 카드와 이동

- **import 카드**: import 문마다 1장이다. 외부 패키지도 묶지 않고 모듈마다 1장이다(`react`, `lucide-react` 각각). 내부 모듈(상대 경로·워크스페이스 패키지)과 외부 패키지는 모양으로 구분한다. Java·C#은 같은 패키지·네임스페이스의 타입을 import 문 없이 쓰므로, 워크스페이스에서 찾은 타입마다 카드를 따로 만든다([9.3](#93-java), [9.4](#94-c)).
- **importer 카드**: 워크스페이스 import 색인에서 이 파일을 가리키는 파일마다 1장이다.
- **export 카드**: 이 파일이 내보내는 이름마다 1장이다. Internal의 정의 카드와 그 이름을 가져가는 importer 카드 사이에 놓인다. 클릭하면 정의 카드와 importer를 강조하고 소스 편집기가 정의로 이동한다. 더블클릭·`Enter`는 포커스까지 정의로 옮긴다. 다시 내보내기면 import 카드처럼 대상 파일로 이동한다.

### 5.1 import 색인 (`ImportIndex`, 확장 호스트)

색인은 언어 어댑터마다 1개다.

1. 그 언어의 첫 캔버스를 열 때 백그라운드로 만든다. `workspace.findFiles`로 어댑터의 파일(`indexInclude`)을 모은다. 공통 제외 폴더(`node_modules`·빌드 폴더·`.git`)에 어댑터의 제외 폴더(`indexExclude`)를 더한다.
2. 파일마다 import 지정자를 읽고(`readImportSpecifiers`) 어댑터의 `resolveImport`로 대상 파일을 찾는다. 결과 경로는 `realpath`로 바꾼다.
   - TS/JS: 가장 가까운 tsconfig의 옵션으로 `ts.resolveModuleName`을 실행한다. `realpath`가 워크스페이스 패키지의 심볼릭 링크(`node_modules/@meldrift/core` → `packages/core`)를 실제 파일로 맞춘다.
   - Java·Python: 패키지·모듈 경로를 파일 경로로 바꿔 색인한 파일 목록에서 찾는다(`com.foo.Bar` → `…/com/foo/Bar.java`).
   - C#: 네임스페이스와 폴더가 달라도 되므로, 먼저 모든 파일의 타입 선언(`MyApp.Core.User`)을 모으고(1단계) 그 다음 import를 푼다(2단계).
3. 이후에는 `FileSystemWatcher`로 바뀐 파일만 다시 읽는다. 파일이 생기거나 지워지면 같은 폴더의 파일도 다시 읽는다(Java 같은 패키지 타입, Python `from . import x`의 대상이 바뀐다). C#은 선언이 바뀐 파일과 같은 네임스페이스의 파일도 다시 읽는다. 설정 파일(`configInclude`)이 바뀌면 해석 캐시를 지우고 전체를 다시 읽는다.
4. 색인이 만들어지는 동안 importer 카드 자리에 "색인 중"을 표시한다. 색인이 바뀌면 열린 캔버스의 모델을 다시 만든다. Java·C#은 같은 패키지 카드와 `using` 대상이 색인 결과에 따라 달라지기 때문이다.

### 5.2 인터랙션

Meldrift 카드의 3단계 인터랙션(`idle → selected → editing`)과 맞춘다.

| 동작 | import 카드 | importer 카드 |
| --- | --- | --- |
| 클릭 (선택) | 소스 편집기가 그 import 문으로 이동해 강조한다. 그 이름을 쓰는 카드와 관계선을 강조한다 | 그 파일이 가져가는 export 카드와 관계선을 강조하고, 툴팁에 가져가는 이름 목록을 보여준다 |
| 더블클릭 · `Enter` · ↗ 버튼 (이동) | 대상 파일을 Meldrift Code 캔버스로 열고, 가져온 이름의 카드를 선택한다 | importer 파일을 캔버스로 열고, 그 파일에서 이 파일을 가리키는 import 카드를 선택한다 |
| `Alt` + 이동 | 기본 텍스트 편집기로 연다 | 기본 텍스트 편집기로 연다 |

- 외부 패키지의 소스는 `node_modules`의 선언 파일(`.d.ts`)이다. 그래서 기본 이동은 하지 않고, `Alt` + 이동일 때만 해석된 파일을 기본 편집기로 연다. 이름의 정의 위치로 바로 가는 것(`vscode.executeDefinitionProvider`)은 아직 구현하지 않았다.
- Java·C#·Python에서 워크스페이스에 없는 대상(JDK, Maven·Gradle·NuGet 의존성, 표준 라이브러리, site-packages)은 외부 카드이고 이동하지 않는다.
- 대상 파일이 여러 개인 import 카드(Java 와일드카드, C# `using`, C# `partial` 클래스)는 이동할 때 Quick Pick으로 파일을 고른다. 1개면 바로 연다.
- 이동은 항상 새 탭으로 연다. `vscode.openWith`에 `preview: false`를 줘서 미리보기 탭끼리 서로 덮어쓰지 않게 한다.
- 대상 파일의 캔버스가 이미 열려 있으면 새로 열지 않고 그 탭으로 가서 `focusObject` 메시지만 보낸다.
- 해석하지 못한 import는 이동할 수 없는 카드로 표시한다.

---

## 6. 캔버스

- 카드에는 이름만 표시한다. 종류는 색과 모양으로 구분한다(Meldrift 메모 팔레트 사용): 함수는 흰색, useEffect는 주황색, 상태는 하늘색, props는 보라색, 상수는 회색, 엔티티(zod 스키마 포함)는 노란색, 외부연결은 테두리 카드에 ↗ 아이콘. 높이는 고정, 폭은 이름 길이에 맞추고, 리사이즈는 없다. 전체 서명은 hover 툴팁으로 보여준다.
- 카드 이름은 이름 하나를 중간에서 자르지 않는다. 쉼표로 나뉜 목록(분해한 훅 반환값 `{ a, b }`, useEffect 의존성, Java·C# 오버로드의 매개변수 타입)이 160px을 넘으면 앞에서부터 들어가는 만큼만 쉼표 단위로 보여주고 `…`와 닫는 괄호를 붙인다(`{ boardList, … }`). 전체 목록은 카드 툴팁에서 쉼표 단위로 줄을 바꿔(한 줄 48자 안팎) 보여준다.
- 카드 툴팁은 브라우저 기본 `title`이 아니라 웹뷰가 직접 그린다(`CardTooltip`, `useCardTooltip`). 마우스를 올리고 0.4초 뒤 카드 아래(공간이 없으면 위)에 VS Code hover 색(`editorHoverWidget-*`)으로 보이고, 마우스를 떼거나 누르거나 휠을 굴리면 사라진다. VS Code 웹뷰에서 기본 `title` 툴팁이 보이지 않는다는 사용자 보고가 있어 바꿨다(원인은 확인 못 함). 쉼표가 없는 긴 이름은 그대로 두고 카드가 넓어진다. 배지·return 항목도 자르지 않는다.
- 카드 폭은 글자 종류별 폭으로 넉넉하게 추정한다: 한글·한자는 1em, `m`·`w`·`M`·`W`·`…`는 0.95em, 대문자는 0.72em, `i`·`l`·괄호 같은 좁은 글자는 0.4em, 나머지는 0.6em, return 항목(고정폭)은 0.61em. Meldrift·JDK·Python 표준 라이브러리·eShop의 카드 65,487개(목록을 줄인 카드 3,004개 포함)를 macOS 기본 글꼴로 렌더링해 모두 추정 폭 안에 들어오는 것을 확인했다.
- 조작은 Meldrift와 같다. 패닝·줌·트랙패드·휠(`useBoardZoom`, `useBoardScroll`, `useBoardPinchZoom`), 카드·프레임 드래그 이동(프레임은 안의 카드와 함께 움직임). 모드 `1` 사각 다중 선택 이동은 아직 구현하지 않았다.
- 카드 모양: 머리줄에 `export` 배지, 종류 배지, 이름을 놓는다. 외부연결 카드는 점선 테두리와 ↗ 버튼을 붙인다. export 카드는 옅은 초록 배경에 초록 배지다. return 카드는 머리줄 아래에 돌려주는 것 목록을 한 줄씩 놓아 높이가 늘어난다(분홍색). 프레임의 위치·크기는 저장하지 않고 안의 카드 범위 + 여백으로 계산한다.
- **관계선**: 기본은 선택한 오브젝트의 관계만 그린다. `BoardWorkspace` 같은 파일은 관계가 수백 개라 전부 그리면 읽을 수 없다. 도구줄 토글로 전체를 표시할 수 있다. 선은 직각으로 꺾이고 끝에 화살표가 붙는다.
- **관계선 경로**(2026-12-14 사용자 요청): 선이 선택한 카드 위를 지나가지 않고, 선끼리 겹치지 않게 한다. 선택하지 않은 카드 위는 지나가도 된다. 한 카드의 같은 변으로 함께 들어오거나 나가는 선은 무리하게 나누지 않고 한 줄기로 합치고, 줄기가 갈라지는 자리는 두 카드 사이 가운데로 한다. 바라보는 변의 중간점끼리 가운데에서 한 번 꺾는 이전 규칙으로는 처음 배치에서 대부분의 선이 카드 밑을 지나 보이지 않았다(측정: `BoardWorkspace.tsx` 관계 366개 중 316개).
  - 연결점: 카드마다 8곳(네 모서리와 네 변의 중간점). 변 중간점은 그 변의 바깥쪽으로, 모서리는 맞닿은 두 변의 바깥쪽(가로 또는 세로)으로 나간다. 들어올 때도 같은 8곳으로, 나가는 방향의 반대로 들어온다. 그래서 선이 카드 변을 따라 붙거나 끝점 카드 안으로 들어가지 않는다.
  - 지나가지 않는 카드: 불이 들어온 카드(선택한 카드와 프레임을 선택하면 그 안의 카드, 그리고 이들과 관계가 있어 테두리에 불이 들어온 카드)와 그 선의 두 끝점 카드. 사방 8px 넓힌 사각형으로 막는다. 처음에는 선택한 카드만 막아 불이 들어온 관계 카드 위로 선이 지나갔다(2026-12-14 사용자 지적, 측정: `CodeWorkspace.tsx` 카드 50장을 하나씩 선택했을 때 7장에서 선 47개). 끝점이 프레임이면 그 프레임을 막는다(다른 끝점을 담고 있으면 막지 않는다). 프레임과 영역은 카드를 담는 틀이라 막지 않는다.
  - 지나갈 수 있는 카드: 불이 들어오지 않은 나머지 카드. 안을 지난 길이 1px당 2를 더해, 돌아가는 길이 짧으면 카드 사이 간격으로 다니고 길면 카드를 가로지른다. 이 카드들의 8px 넓힌 테두리도 격자에 넣어 간격 한가운데로 다닐 수 있게 한다.
  - 그리는 순서: 경로를 찾은 선은 선택하지 않은 카드 위, 선택한 카드 밑에 그린다(선 레이어 z-index 3, 카드 2, 선택한 카드 3이고 카드가 뒤에 그려짐). 불이 들어온 관계 카드는 선이 피해 가므로 선 밑에 있어도 가려지지 않는다. 마크다운 캔버스의 첨부 연결선은 지금처럼 카드 밑에 그린다.
  - 경로 찾기: 막는 카드 테두리·지나갈 수 있는 카드 테두리·연결점 좌표로 격자를 만들고, A*로 "길이 + 꺾일 때마다 30 + 카드 안을 지난 값 + 다른 선과 겹친 값 + 꺾이는 줄에서 떨어져 지난 값"이 가장 작은 직각 경로를 찾는다. 출발 연결점과 도착 연결점도 이 계산으로 고른다(두 카드의 연결점을 모두 출발·도착 후보로 넣는다). 값이 같으면 모서리보다 변 중간점을 쓴다.
  - 합치는 선: 한 카드에서 같은 쪽(상대 카드와 가로로 더 많이 떨어져 있으면 왼쪽·오른쪽, 세로로 더 많이 떨어져 있으면 위·아래)에 있는 카드들로 나가는 선이 둘 이상이거나 그 카드들에서 들어오는 선이 둘 이상이면 한 묶음으로 합친다. 같은 쪽에 나가는 선과 들어오는 선이 함께 있으면 선이 많은 쪽만 합친다(같으면 들어오는 쪽). 나가는 선과 들어오는 선을 한 줄기로 합치면 화살표 방향을 알 수 없어서다.
  - 합쳐지는 자리: 묶음의 선은 묶음 카드와 상대 카드 모두 서로 바라보는 변의 가운데 연결점으로 드나든다(상대 카드가 다른 묶음에도 들면 그 묶음의 변을 따른다). 줄기가 갈라지는 줄(왼쪽·오른쪽이면 세로줄, 위·아래면 가로줄)은 묶음 카드 변과 상대 카드 변 사이의 가운데(5:5)에 둔다. 상대 카드까지 거리가 서로 다르면 가까운 카드부터 보아, 무리에서 가장 가까운 카드 거리의 2배 안에 있는 카드끼리 한 무리로 두고 그 가장 가까운 카드와의 가운데 줄을 함께 쓴다. 한 줄로 두면 바로 옆 카드 때문에 줄이 묶음 카드에 붙고 먼 카드의 선이 길게 돌아오기 때문이다(측정: `canvas-layout.ts`에서 선택한 카드 옆 16px 카드와 700px 넘게 떨어진 카드가 한 묶음). 묶음이 아닌 선도 두 카드 사이 가운데 줄에서 꺾는다. 선이 이 줄과 나란히 지나면 줄에서 떨어진 거리에 따라 1px당 최대 1을 더해(두 카드 사이 거리만큼 떨어지면 1), 값이 같은 경로 중 이 줄에서 꺾는 경로를 고른다. 그 줄이 선택하지 않은 카드를 지나는 등 값이 더 크면 가까운 다른 줄에서 꺾는다. 이전에는 값이 같은 경로 중 아무 것이나 골라 갈라지는 자리가 한쪽 카드에 붙었다. 비율은 엑셀 같은 꺾인 연결선처럼 가운데로 한다(2026-12-14 사용자 결정).
  - 다른 선 피하기: 보이는 관계를 짧은 것(두 카드 가운데 사이 거리)부터 차례로 찾는다. 앞서 찾은 선과 같은 줄을 지나면 겹친 길이 1px당 3을 더하고, 앞서 찾은 선이 쓴 연결점을 쓰면 150을 더한다. 출발 카드나 도착 카드가 같은 선끼리는 더하지 않는다. 값은 1/50, 2/100, 3/150을 비교해 겹침이 가장 적은 3/150으로 정했다(카드를 가로지르는 길이는 조금 늘어남).
  - 관계 하나에 선 하나: 같은 두 카드 사이의 관계라도 종류가 다르면(예: `read`와 `write`) 따로 찾는다.
  - 겹친 선 벌리기: 그래도 같은 줄에서 겹치는 구간은 6px 간격으로 나란히 벌린다. 출발 카드나 도착 카드가 같은 선은 한 자리에 둔다(합쳐진 채로 둠). 선택한 카드와 그 선들의 끝점 카드 가장자리 3px 안으로는 옮기지 않고, 자리가 모자라면 간격을 줄이고, 2px보다 좁아지면 벌리지 않는다. 연결점에 붙은 처음·마지막 구간은 연결점이 움직이지 않도록 옮기지 않는다. 나란히 놓는 순서는 서로의 구간 안에서 꺾이는 방향(위·아래, 왼쪽·오른쪽)을 보고 덜 엇갈리게 정한다. 벌린 자리가 다른 선과 2px 안에서 겹치면 묶음 전체를 1.5px·3px씩 밀어 빈자리를 찾는다.
  - 남는 겹침: 출발 카드도 도착 카드도 다른 선이 한 연결점을 함께 쓰면 그 연결점에서 첫 꺾임까지는 겹친다. 연결점에 붙은 구간끼리 한 줄에 놓인 경우와 벌릴 자리가 없는 곳도 겹친다.
  - 찾는 범위: 두 끝점을 감싸는 사각형을 사방 120px 넓혀 그 안에 걸치는 카드만 본다. 길이 없으면 모든 카드로 다시 찾고, 그래도 없으면(카드가 겹쳐 연결점이 막힘) 이전 규칙으로 그린다.
  - 다시 계산: 선끼리 서로 피하므로 선마다 따로 기억하지 않는다. 보이는 관계, 카드·프레임의 위치·크기, 선택이 바뀌면 보이는 선을 모두 다시 찾고, 그대로면 지난 결과를 쓴다. 카드·프레임·영역을 끄는 동안에는 두 끝점이 같은 만큼 움직인 선(움직이지 않은 선 포함)은 지난 경로를 그만큼 옮겨 그리고, 한쪽 끝점만 움직인 선은 한 번 움직일 때 12개까지 다른 선을 피해 다시 찾는다. 12개를 넘는 선은 놓을 때까지 이전 규칙으로 그린다. 놓으면 모두 다시 찾는다. 선이 91개인 카드를 끌 때 모두 다시 찾으면 한 번 움직일 때 122ms가 걸렸다(측정: `BoardWorkspace.tsx`, 선 하나 약 1.3ms).
  - 마크다운 캔버스의 첨부 연결선(`attach`)은 이 규칙을 쓰지 않는다(Meldrift 모서리 연결선, [17.8](#178-75px-모서리-연결)).
  - 코드: 경로 찾기는 `src/webview/features/board/relation-route.ts`, 겹친 선 벌리기는 `relation-spread.ts`, 차례·기억은 `useRelationRoutes.ts`. 이전 규칙(`getRelationPath`)은 `relation-path.ts`에 남겨 길이 없을 때와 끄는 동안 12개를 넘는 선에 쓴다.
- **영역**: 캔버스를 Import · Internal · Export 3개 영역으로 나눈다.
  - 영역의 위치·크기는 저장하지 않는다. 속한 카드(Internal은 프레임 포함) 범위 + 여백으로 계산한다(프레임과 같은 방식). 카드를 영역 밖으로 끌면 영역이 늘어난다.
  - 머리줄에 영역 이름과 카드 수를 표시한다. 머리줄을 끌면 그 영역의 카드가 함께 움직인다. 선택은 없다.
  - 프레임·영역을 끌 때는 머리줄이 캔버스 밖(음수 좌표)으로 나가지 않게 막는다.
  - 색: Import 회색, Internal 하늘색, Export 초록색. 옅은 배경과 테두리만 써서 카드·관계선보다 뒤에 있다.
- **처음 배치**(저장된 좌표가 없을 때):
  - Import 영역(왼쪽): import 카드 열.
  - Internal 영역(가운데): 위쪽 줄에 엔티티·상수, 그 아래 소스 순서대로 프레임과 카드. 프레임 안은 위에서부터 props 줄, 상태 줄, 함수 격자, useEffect 줄, return 줄.
  - Export 영역(오른쪽): export 카드 열, 그 오른쪽에 importer 카드 열.
- **새로 생긴 오브젝트**는 소스에서 바로 앞 오브젝트 근처의 빈자리에 놓는다(Meldrift `board-scatter`의 최소 간격 규칙). 기존 카드는 움직이지 않는다.
- **재정렬**: 도구줄 `Rearrange` 버튼으로 이 캔버스의 모든 카드를 처음 배치로 다시 놓는다. 손으로 옮긴 좌표가 모두 바뀌므로 호스트가 VS Code 모달(`showWarningMessage`, `modal: true`)로 확인을 받는다. 웹뷰 안에서는 `confirm()`이 동작하지 않는다(웹뷰 iframe에 `allow-modals`가 없음, 추정).
  - 확인하면 호스트가 이 파일의 저장된 좌표를 모두 지운다(지금 없는 키의 좌표 포함). 지우지 않으면 브랜치를 바꿨다가 돌아왔을 때 예전 좌표가 새 배치와 겹친다.
  - 웹뷰는 처음 배치를 계산해 `moveObjects`로 저장한다. 뷰포트 배율은 그대로 두고, 선택한 카드(없으면 맨 왼쪽 위 카드)가 화면 밖이면 그 카드로 스크롤한다.
  - 되돌리기는 없다.
- 생성·삭제는 캔버스에서 하지 않는다. 코드에서 함수를 지우면 카드가 사라지고, 새로 쓰면 카드가 생긴다.

---

## 7. 소스 편집기 연동 (`SourceEditor`)

- 소스 편집기는 VS Code 기본 텍스트 편집기다. 편집·저장·Undo·검색·정의 이동·참조 찾기·이름 바꾸기·자동완성·포매터·확장 기능은 모두 VS Code가 한다. 캔버스는 문서가 바뀌면 150ms 묶어 다시 계산한다.
- **카드 → 소스 (추적)**
  - 클릭: 소스 편집기가 그 카드의 범위로 스크롤한다(범위가 이미 화면 안이면 그대로, 아니면 시작 줄을 위쪽에). 커서를 이름 앞에 놓고, 범위 전체 줄에 강조 배경(`editor.rangeHighlightBackground`)과 개요 눈금자 표시를 붙인다. 키보드 포커스는 캔버스에 남는다.
  - 더블클릭·`Enter`: 같은 이동 뒤 포커스를 소스 편집기로 옮긴다. import·importer 카드는 대신 그 파일로 이동한다([5.2](#52-인터랙션)).
  - export 카드는 정의 카드의 범위로, import 카드는 import 문으로 간다. importer 카드는 다른 파일이라 강조만 지운다.
  - 소스 편집기가 닫혀 있으면 옆 그룹에 다시 연다. 빈 곳을 눌러 선택을 풀면 강조를 지운다.
- **소스 → 카드 (역추적)**
  - 소스 편집기에서 커서가 옮겨 가면(키보드·마우스·정의 이동 등) 200ms 뒤 커서를 감싸는 가장 안쪽 카드를 선택하고, 캔버스를 그 카드로 스크롤한다(이미 화면 안이면 그대로). 강조도 그 카드로 옮긴다.
  - 가장 안쪽 카드가 이미 선택한 카드(export 카드면 그 정의 카드)이면 그대로 둔다. 카드 클릭으로 확장이 옮긴 커서는 다시 처리하지 않는다. 캔버스가 숨겨져 있으면 하지 않는다.
- 선택 상태는 세션(확장 호스트)이 가진다. 웹뷰가 숨겨졌다가 다시 그려지면 `init`으로 받는다. 문서가 바뀌어 선택한 키가 사라지면 커서가 있는 카드로 옮긴다.
- 미저장 변경: 저장된 내용과 범위 텍스트가 다른 카드에 점을 붙인다.

---

## 8. 선택 피드백

| 상태 | 캔버스 | 소스 편집기 |
| --- | --- | --- |
| hover | 카드 테두리가 진해진다 | 없음 |
| 선택 | sky 점선 테두리(Meldrift `.card-selected`). 관련 카드는 호출하는 쪽·받는 쪽을 다른 색 테두리로, 관계없는 카드와 선은 흐리게 | 범위 전체 줄 강조 배경, 개요 눈금자 표시, 커서는 이름 앞 |
| 미저장 변경 | 카드 오른쪽 위 점 | 탭의 미저장 표시 (VS Code 기본) |

- 커서를 따라 선택이 바뀌면 캔버스가 그 카드로 이동한다(Meldrift `focusMemoById`처럼 중앙으로 스크롤, 이미 화면 안이면 움직이지 않음).

---

## 9. 아키텍처

```mermaid
flowchart LR
    Doc["TextDocument<br/>(코드 원본)"] -->|"onDidChangeTextDocument"| Provider
    subgraph Host["확장 호스트 (Node)"]
        Provider["CodeCanvasEditorProvider<br/>세션 목록 · 탭 이동"] --> Session["CodeCanvasSession<br/>문서 1개 ↔ 웹뷰 1개"]
        Session --> Adapter["LanguageAdapter<br/>오브젝트 분해 · 파일 안 관계<br/>(TS 구문 파서 · tree-sitter)"]
        Session --> Index["ImportIndex<br/>워크스페이스 import 색인<br/>(C#은 타입 선언 색인 포함)"]
        Session --> Layout["LayoutStore<br/>카드 좌표"]
        Session --> Source["SourceEditor<br/>옆 편집기 · 강조 · 커서 추적"]
    end
    Source -->|"revealRange · setDecorations"| Editor["소스 편집기<br/>(VS Code 기본 편집기)"]
    Editor -->|"onDidChangeTextEditorSelection"| Source
    Editor -->|"편집"| Doc
    Session <-->|"postMessage"| Workspace
    subgraph View["웹뷰 (React)"]
        Workspace["CodeWorkspace (허브)"] --> Canvas["캔버스<br/>카드 · 프레임 · 영역 · 관계선"]
    end
```

- 원본은 둘이다. 코드는 TextDocument, 좌표는 `LayoutStore`. 웹뷰 상태는 이 둘에서 만든 결과일 뿐이다.
- 문서가 바뀌면 150ms 묶어서 다시 분해하고 `documentChanged`를 보낸다. 1,223줄 분해가 2.4ms라 매번 전체를 다시 분해해도 된다. tree-sitter 언어도 처음에는 매번 전체를 파싱하고, 측정해서 느리면 증분 파싱(`tree.edit`)을 쓴다.

### 9.1 언어 어댑터

```ts
type ImportSpec = {
    specifier: string;
    names: string[];
};

type WorkspaceIndex = {
    filesEndingWith(pathSuffix: string): string[];
    filesDeclaring(qualifiedName: string): string[];
};

interface LanguageAdapter {
    readonly languageIds: readonly string[];
    readonly fileExtensions: readonly string[];
    readonly indexInclude: string;
    readonly indexExclude: readonly string[];
    readonly configInclude: string | null;
    prepare(): Promise<void>;
    extractCodeObjects(text: string, fileName: string, workspace: WorkspaceIndex): CodeObject[];
    resolveLocalRelations(text: string, fileName: string, objects: CodeObject[]): CodeRelation[];
    readDeclarations?(text: string, fileName: string): string[];
    readImportSpecifiers(text: string, fileName: string): string[];
    readImports(text: string, fileName: string): ImportSpec[];
    resolveImport(spec: ImportSpec, fileName: string, workspace: WorkspaceIndex): string[];
    extractExports(text: string, fileName: string, objects: CodeObject[]): CodeExport[];
    clearResolutionCache(): void;
}
```

- `prepare()`는 파서를 준비한다. TS는 할 일이 없고, tree-sitter 언어는 런타임과 문법 wasm을 불러온다. `resolveCustomTextEditor`(비동기로 바꾼다)와 색인 빌드가 먼저 기다린다. 실패하면 그 캔버스를 지원하지 않는 언어처럼 보여주고 오류를 로그에 남긴다.
- `WorkspaceIndex`는 `ImportIndex`가 구현한다. `filesEndingWith`는 색인한 파일 목록에서 경로 끝으로 찾고(Java·Python), `filesDeclaring`은 1단계에서 모은 타입 선언으로 찾는다(C#). 색인이 끝나기 전에는 찾은 만큼만 돌려준다.
- `readDeclarations`가 있는 어댑터(C#)만 색인 1단계를 거친다.
- `configInclude`는 바뀌면 import 해석을 처음부터 다시 할 설정 파일 패턴이다. TS만 쓴다(`**/{tsconfig,jsconfig}*.json`). Java·C#·Python은 `null`이다.
- `resolveImport`는 동기이고 대상 파일 목록을 돌려준다. 빈 목록이면 해석하지 못한 것이다. `spec.names`는 Java 와일드카드·C# `using`·Python `from x import a`에서 이 파일이 쓰는 이름의 파일만 고르는 데 쓴다. 색인은 지정자만(`names: []`) 넘기고, 캔버스의 import 카드는 카드의 이름까지 넘긴다.
- `readImportSpecifiers`는 색인용 가벼운 읽기, `readImports`는 importer 카드에 보일 가져간 이름까지 읽는다. importer의 이름을 지정자로 맞추므로 둘은 같은 지정자를 돌려줘야 한다.
- `extractExports`는 내보내는 이름과 정의 카드를 돌려준다. importer의 `targets`와 다른 캔버스에서 이동해 왔을 때 선택할 카드는 언어와 무관하게 이 목록에서 고른다(`exportKeysFor`).
- `fileExtensions`는 탭 이동에서 대상 파일을 캔버스로 열 수 있는지 판단할 때 쓴다(지금의 `canvasExtensions`를 대신한다). `package.json`의 `customEditors.selector`(`*.java`, `*.cs`, `*.py`)와 메뉴 `when` 조건(`java`, `csharp`, `python`)은 정적이라 손으로 맞춘다.

캔버스·소스 편집기 연동·좌표 저장은 언어를 모른다. 언어를 늘리는 일은 어댑터 하나를 추가하는 일이다. 코드 편집과 구문 강조는 VS Code와 그 언어 확장이 한다.

| 언어 | 분해 | 상태 / 엔티티 | import 해석 |
| --- | --- | --- | --- |
| TS/JS·React (v1) | TypeScript 구문 파서 | 훅 반환값·클래스 필드 / `type`·`interface`·`enum`·zod | `ts.preProcessFile` + `ts.resolveModuleName` |
| Java | tree-sitter(`tree-sitter-java`) | 필드 / `interface`·`enum`·`record`·데이터 클래스 | 패키지 경로 → 파일 경로. 같은 패키지 타입 포함 |
| C# | tree-sitter(`tree-sitter-c-sharp`) | 필드·자동 속성 / `interface`·`enum`·`record`·데이터 클래스 | 타입 선언 색인(`네임스페이스.타입` → 파일). `using`은 쓰는 타입의 파일로 묶는다 |
| Python | tree-sitter(`tree-sitter-python`) | `self.x`·클래스 속성·`global` 변수 / `@dataclass`·`Enum`·`TypedDict`·`BaseModel` 등 | 모듈 경로 → `a/b.py`·`a/b/__init__.py` |

- 세 언어 모두 언어 서버를 쓰지 않는다. 캔버스는 구문 트리와 색인만으로 만들고, 정의 이동·참조 찾기는 소스 편집기에서 각 언어 확장(Red Hat Java, C# Dev Kit, Pylance 등)이 한다.
- 중첩 함수·람다·익명 클래스는 TS처럼 감싸는 카드에 포함된다. 중첩 클래스는 바깥 클래스와 별도의 프레임(`Outer.Inner`)이 된다. 프레임은 두 단계(프레임 → 카드)라 프레임 안에 프레임을 두지 않는다. 처음 배치에서 프레임 안 상수·엔티티는 기존 `frameRowOrder`대로 놓인다.

### 9.2 tree-sitter 공통 기반

- 패키지: `web-tree-sitter`(런타임, 확장 번들에 넣음)와 문법 3개(`tree-sitter-java`, `tree-sitter-c-sharp`, `tree-sitter-python`). 문법 패키지에는 네이티브 바인딩도 있지만 쓰지 않고 wasm만 쓴다. 네이티브 모듈은 OS·VS Code(Electron) 버전마다 빌드가 필요하다.
- `languages/tree-sitter/tree-sitter-runtime.ts`: `Parser.init()`은 한 번만 한다. 문법은 그 언어의 첫 캔버스나 색인이 쓸 때 `Language.load()`로 불러온다. wasm 위치는 `activate`에서 `dist/grammars/`로 정하고, 테스트는 `node_modules`의 파일을 가리킨다.
- `languages/tree-sitter/syntax-tree.ts`: 세 언어가 같이 쓰는 처리다. 노드 순회, 이름·범위 읽기, 앞 주석을 범위에 붙이기, 카드 키 만들기. 필드 이름(`fieldOf`)은 트리마다 커서로 한 번 모아 둔다. `node.child(i)`가 i에 비례해 느려서, 노드마다 부모의 자식을 훑으면 6,000줄 파일에서 0.7초가 걸렸다.
- `languages/tree-sitter/syntax-relations.ts`: 세 언어가 같이 쓰는 관계 계산이다. 언어별 `-relations.ts`는 식별자마다 역할(건너뜀·선언·이름·`this.`/`self.` 멤버)만 정하고, 이름 찾기·가림·소유 카드·관계 종류는 여기서 한다. 타입 위치의 이름은 타입이 될 수 있는 카드(프레임·엔티티·import)에만 잇는다. C#의 `public Address Address { get; }`처럼 타입과 이름이 같은 속성·생성자로 잘못 잇지 않기 위해서다.
- `languages/workspace-paths.ts`: 경로 끝 비교(`isPathEndingWith`)와 여러 후보 중 이 파일과 가까운 것 고르기(`preferNearestFiles`). Java·Python이 쓴다.
- 언어 폴더는 TS와 같은 구성이다: `-source.ts`(파싱·공통 읽기), `-objects.ts`, `-relations.ts`, `-imports.ts`, `-exports.ts`, `-adapter.ts`.
- 트리 수명: wasm 메모리는 GC되지 않으므로 다 쓴 `Tree`는 `delete()`한다. 언어마다 마지막 (파일, 텍스트)의 트리 1개를 캐시해 `extractCodeObjects`·`resolveLocalRelations`·`extractExports`가 파싱 1번을 나눠 쓴다. 새 텍스트가 오면 이전 트리를 지운다. 색인은 파일마다 파싱하고 바로 지운다.
- 입력 중 문법 오류: `ERROR` 노드 안의 선언도 찾을 수 있는 만큼 카드로 만든다. 카드가 잠깐 사라져도 좌표는 남아 있다가 돌아온다([10장](#10-좌표-저장-layoutstore)).
- 오프셋: 카드 범위는 JS 문자열 오프셋(UTF-16)이다. 노드의 `startIndex`가 같은 단위라 변환하지 않는다([1.1](#11-확인한-것과-추정)).
- 빌드: `esbuild.mjs`가 런타임 wasm과 문법 wasm 3개를 `dist/grammars/`로 복사한다. `web-tree-sitter`는 `.cjs` 빌드로 별칭을 건다(ESM 빌드는 CJS 번들에서 깨진다). `.vscodeignore`는 이미 `dist/**`를 포함한다. VSIX는 8 MB 넘게 커진다(C# 문법만 7.25 MB).
- 설치는 직접 실행한다. `web-tree-sitter`는 `typescript`처럼 번들에 들어가므로 `dependencies`, 문법은 빌드 때 wasm만 복사하므로 `devDependencies`다.

  ```sh
  npm install web-tree-sitter
  npm install -D --ignore-scripts tree-sitter-java tree-sitter-c-sharp tree-sitter-python
  ```

  `--ignore-scripts`는 문법 패키지의 네이티브 빌드(install 스크립트)를 건너뛴다. 이후 `npm install`·`npm ci`는 스크립트를 실행하는데, 패키지에 프리빌드가 들어 있어 보통 문제없을 것으로 추정한다.

### 9.3 Java

| 카드 | Java |
| --- | --- |
| 프레임 | 엔티티가 아닌 클래스 |
| 함수 | 메서드(배지 `method`, `static`, `abstract`), 생성자(`constructor`) |
| 상태 | 필드(`field`, `static field`, `final field`) |
| 상수 | `static final` 필드 |
| 엔티티 | `interface`, `enum`, `record`, `@interface`, 필드만 있는 클래스, `@Entity`·`@Embeddable`·`@MappedSuperclass`·`@Data`·`@Value`가 붙은 클래스. 중첩 타입이면 바깥 프레임 안의 카드다 |
| import | `import` 문 1개 = 1장. 라벨은 단순 이름(`Bar`, `com.foo.*`, `static max`), 키는 `import:<정규화 이름>`. 같은 패키지 타입은 import 문이 없어도 워크스페이스에서 찾은 타입마다 1장(`same package` 배지, 범위는 `package` 줄) |
| export | 최상위 타입 1개 = 1장. 배지는 `public` 또는 `package` |

- 해석: `com.foo.Bar` → `filesEndingWith("com/foo/Bar.java")`. 없으면 끝 이름을 하나씩 떼며 중첩 타입·정적 멤버로 본다(`com.foo.Bar.Inner` → `com/foo/Bar.java`). 와일드카드와 같은 패키지는 이 파일에서 쓰는 대문자 이름마다 같은 방식으로 찾는다. 같은 경로가 여러 소스 루트에 있으면 이 파일의 소스 루트(파일 경로에서 패키지 경로를 뺀 곳)를 먼저 쓴다.
- public 최상위 타입은 파일 이름과 같아야 하는 언어 규칙과 패키지 = 폴더 관례(Maven·Gradle)에 기댄다. 한 파일에 둔 두 번째 최상위 타입과 관례를 따르지 않는 배치는 찾지 못한다.
- 워크스페이스에 없는 대상(JDK, Maven·Gradle 의존성, `target/generated-sources`의 생성 코드)은 외부 카드다. `java.lang` 타입은 import 문이 없어 카드도 없다.
- 같은 패키지 카드는 모두 `package` 줄을 범위로 가지므로, 커서가 `package` 줄에 있으면 그중 첫 카드를 선택한다.
- 관계:
  - `m()`·`this.m()`은 같은 클래스의 메서드로 `call`. 오버로드는 같은 이름 모두에 잇는다(인자 개수는 보지 않는다).
  - `new C()`·`C.m()`에서 `C`가 이 파일의 타입이면 그 프레임·엔티티로 `call`.
  - 필드 이름·`this.x` 읽기는 `read`, 대입·`++`·`--`는 `write`.
  - 타입 위치(필드·매개변수·반환·제네릭 인자·`extends`·`implements`)는 `type`. 타입 위치의 이름은 프레임·엔티티·import 카드에만 잇는다. 클래스 안에서 반환 타입으로 쓴 자기 클래스 이름은 생성자가 아니라 프레임을 가리킨다.
  - import한 이름(애너테이션 포함)은 그 import 카드로 `import`.
  - 매개변수·지역 변수에 가려진 필드 이름은 `this.`가 없으면 잇지 않는다. `super.m()`은 잇지 않는다.
- 색인 지정자: 단일 import는 그대로, 와일드카드·같은 패키지는 이 파일에서 쓰는 대문자 이름을 붙인 후보(`com.foo.Baz`)다. 해석되지 않는 후보는 버린다. `readImports`도 같은 정규화 이름에 단순 이름을 붙여 돌려준다.
- 제외 폴더: `target`, `.gradle`(공통의 `build`·`out` 외).

### 9.4 C#

| 카드 | C# |
| --- | --- |
| 프레임 | 엔티티가 아닌 `class`·`struct` |
| 함수 | 메서드, 생성자(`constructor`), 본문이 있는 속성(`get { … }`·`=> …`, 배지 `property`), 연산자. 로컬 함수·람다는 메서드 카드에 포함된다 |
| 상태 | 필드, 자동 속성(`{ get; set; }`, 배지 `property`), 이벤트 필드 |
| 상수 | `const`, `static readonly` 필드 |
| 엔티티 | `interface`, `enum`, `record`, `delegate`, 필드·자동 속성만 있는 클래스·구조체, `[Table]`이 붙은 클래스 |
| import | `using` 1개 = 1장. 라벨은 네임스페이스(`MyApp.Core.Models`), 별칭이면 별칭, `using static`은 타입 이름. 같은 네임스페이스와 상위 네임스페이스의 타입은 using 없이 쓰므로 찾은 타입마다 1장(`same namespace` 배지, 범위는 `namespace` 줄) |
| export | 최상위 타입 1개 = 1장. 배지는 `public` 또는 `internal`(생략 시) |

- 색인 1단계(`readDeclarations`)가 파일마다 최상위 타입을 `네임스페이스.타입`으로 모은다. 파일 범위 `namespace N;`와 블록 `namespace N { }`를 모두 읽고, 중첩 네임스페이스는 이어 붙인다.
- 해석: `using N;` 카드의 대상은 이 파일에서 쓰는 타입 이름 T마다 `filesDeclaring("N.T")`를 모은 것이다. `partial` 클래스는 여러 파일이 같은 이름을 선언하므로 모두 대상이다. 별칭·`using static`은 그 타입을 바로 찾는다.
- 워크스페이스에 선언이 없는 네임스페이스(`System.*`, NuGet 패키지)는 외부 카드다.
- `global using`과 SDK의 암시적 using(`ImplicitUsings`)은 처음에는 다루지 않는다. 이것으로만 들어오는 워크스페이스 타입은 import 카드와 관계가 생기지 않는다.
- 관계: Java와 같다. 속성 읽기·대입도 필드처럼 `read`·`write`, `base.m()`은 잇지 않는다. 특성(`[Required]`)은 import한 이름이면 `import`.
- 색인 지정자: 별칭·`using static` 대상은 그대로, `using`과 같은·상위 네임스페이스는 이 파일에서 쓰는 타입 이름을 붙인 후보다.
- 선언이 바뀐 파일이 있으면 같은 네임스페이스의 파일을 다시 읽는다. 다른 네임스페이스에서 `using`으로 새 타입을 쓰는 파일은 그 파일이 바뀔 때까지 갱신되지 않는다.
- 제외 폴더: `bin`, `obj`.

### 9.5 Python

| 카드 | Python |
| --- | --- |
| 프레임 | 엔티티가 아닌 `class`. 함수는 프레임이 되지 않는다(중첩 `def`·데코레이터 래퍼는 그 함수 카드에 포함) |
| 함수 | 최상위 `def`·`async def`(배지 `function`), 메서드(`method`, `staticmethod`, `classmethod`, `property`, `__init__`은 `constructor`) |
| 상태 | `__init__`에서 대입한 `self.x`(범위는 그 대입문), 클래스 본문의 속성, 함수가 `global`로 바꾸는 모듈 변수 |
| 상수 | 그 밖의 모듈 변수(`logger = …`, `MAX_SIZE = …`) |
| 엔티티 | `@dataclass`·`@attrs.define`이 붙은 클래스, `Enum`·`TypedDict`·`NamedTuple`·`BaseModel`·`Protocol`을 상속한 클래스, 타입 별칭(`type X = …`, `X: TypeAlias = …`, `TypeVar`) |
| import | 모듈 1개 = 1장(`import a, b`는 2장, `from x import a, b`는 `x` 1장). 라벨은 모듈(`os.path`, `.utils`) |
| export | `__all__`이 있으면 그 이름들(배지 `__all__`), 없으면 `_`로 시작하지 않는 최상위 함수·클래스·변수(배지 `public`, import한 이름 제외) |

- `self.x` 상태 카드는 `__init__` 카드 범위 안에 있다. 커서는 가장 안쪽 카드를 고르므로 그 대입문에서는 상태 카드, 나머지에서는 `__init__` 카드가 선택된다. 클래스 속성과 `self.x`가 같은 이름이면 카드 1장이다.
- 해석:
  - 상대 import(`.utils`, `..core`)는 파일 폴더에서 점 개수만큼 올라가 찾는다.
  - 절대 import(`app.core.db`)는 먼저 이 파일의 루트(`__init__.py`가 있는 폴더를 따라 올라간 최상위 패키지의 부모)에서 `app/core/db.py` → `app/core/db/__init__.py` 순서로 찾는다. 없으면 `filesEndingWith("app/core/db.py")`·`filesEndingWith("app/core/db/__init__.py")`로 찾되, `app` 폴더의 부모에 `__init__.py`가 없는 것(루트가 될 수 있는 것)만 남기고 이 파일과 가까운 것을 고른다. 워크스페이스 폴더·`src/`를 루트로 따로 두지 않는다.
  - `from x import a`는 `a`가 하위 모듈(`x/a.py`)일 수 있어 그것도 대상에 넣는다.
- 워크스페이스에 없는 대상(표준 라이브러리, site-packages)은 외부 카드다.
- importer가 가져가는 이름: `from mod import a, b`는 `a`, `b`. `import mod`·`from pkg import mod`는 `*`(모든 export).
- 관계:
  - `f()`는 함수 카드, `self.m()`·`cls.m()`은 같은 클래스 메서드, `ClassName()`은 그 프레임·엔티티로 `call`. 데코레이터로 쓴 함수도 `call`.
  - `self.x` 읽기·대입은 `read`·`write`, `global x` 뒤의 대입은 `write`.
  - 타입 힌트(`x: Foo`, `-> Foo`)는 `type`.
  - 함수 안에서 대입한 이름은 `global`·`nonlocal`이 아니면 지역 이름이라 잇지 않는다. 받는 쪽을 모르는 `obj.method()`는 TS처럼 잇지 않는다.
- `@overload` 선언은 TS 오버로드처럼 구현과 한 블록으로 묶는다.
- 모듈 수준 `if`·`try`(`elif`·`else`·`except`·`finally` 포함) 안의 import·함수·클래스·변수도 최상위로 본다(`try: from fast import parse` / `except ImportError: def parse(...)`). 함수 본문·`with` 안은 보지 않는다.
- 같은 이름에 여러 번 대입한 모듈 변수·클래스 속성은 첫 대입만 카드다. 같은 이름의 함수·클래스(`if`/`else` 양쪽 정의)는 각각 카드다(`parse`, `parse#2`).
- export 대상은 이 파일의 정의가 먼저고, 없으면 그 이름을 가져온 import 카드다. 실행해야 알 수 있는 이름(`globals()`, `from x import *`로 받은 이름, 모듈 `__getattr__`)은 대상 없는 export 카드다.
- 제외 폴더: `.venv`, `venv`, `.tox`, `__pycache__`, `site-packages`.

---

## 10. 좌표 저장 (`LayoutStore`)

```json
{
    "positions": {
        "BoardWorkspace.applyContent": { "x": 440, "y": 380 },
        "import:react": { "x": 80, "y": 80 }
    },
    "viewport": { "zoom": 1, "scrollLeft": 0, "scrollTop": 0 },
    "sizes": {
        "section:설치": { "width": 520, "height": 240 }
    }
}
```

- 프레임 좌표는 저장하지 않는다. 안의 카드 범위에서 계산한다.
- `sizes`는 사용자가 크기를 바꾼 마크다운 카드만 갖는다([17.4](#174-화면)). 코드 카드는 크기를 바꾸지 않는다. 이 키가 없던 저장값은 빈 `sizes`로 읽는다. 사라진 키를 남기는 규칙은 좌표와 같다. 키가 밀려 다른 카드가 그 키를 받으면(첨부 번호, [17.3](#173-키와-범위)) 웹뷰가 `null`을 보내 그 키의 크기를 지운다.

- 저장 위치는 개인 저장소인 `ExtensionContext.workspaceState`다. 키는 `layout:v2:<워크스페이스 기준 상대 경로>`다. 영역 3분할로 처음 배치가 바뀌어 v2로 올렸고, 이전 좌표는 읽지 않는다. 레포에 파일이 생기지 않고 팀과 공유하지 않는다.
- 카드 이동이 끝나면 저장한다(500ms 묶음). 코드 파일은 건드리지 않는다.
- 사라진 키의 좌표는 바로 지우지 않는다. 브랜치를 바꿨다가 돌아왔을 때 자리를 되살리기 위해서다. 지금 없는 키는 파일당 300개까지 남기고 넘으면 오래된 것부터 정리한다.
- 재정렬([6장](#6-캔버스))을 확인하면 그 파일의 좌표를 모두 지운다(`resetPositions`). 뷰포트와 크기는 남긴다.

---

## 11. 메시지 프로토콜 (`src/shared/protocol.ts`)

| 방향 | 메시지 | 내용 |
| --- | --- | --- |
| 웹뷰 → 호스트 | `ready` | |
| | `selectObject` | `key`(선택 해제는 `null`), `focusEditor`(더블클릭·`Enter`면 `true`) |
| | `moveObjects` | `positions` (바뀐 좌표만) |
| | `saveViewport` | `viewport` (`zoom`, `scrollLeft`, `scrollTop`) |
| | `openLink` | `key`, `inEditor` |
| | `rearrangeCanvas` | 없음. 재정렬 확인을 요청한다 |
| | `editSection` | `key`, `markdown`. 마크다운 메모 카드 안 편집([17.5](#175-카드-안-편집)) |
| | `createSection` | `afterKey`(선택이 없으면 `null`). 새 메모([17.6](#176-새-카드와-삭제)) |
| | `deleteObject` | `key`. 마크다운 카드 삭제. 확인 모달은 호스트가 띄운다 |
| | `reorderSections` | `keys`(메모 키 전체의 새 순서, [17.7](#177-순서-변경)) |
| | `createAttachment` | `afterKey`(선택이 없으면 `null`), `kind`(`table`·`mermaid`·`image`). 새 첨부([17.6](#176-새-카드와-삭제)) |
| | `editAttachment` | `key`, `content`(표: `columns`·`aligns`·`rows`, Mermaid: `code`). 표·Mermaid 카드 안 편집([17.5](#175-카드-안-편집)) |
| | `moveAttachment` | `key`(첨부), `toKey`(메모). 75px 모서리 연결로 다른 섹션에 옮김([17.8](#178-75px-모서리-연결)) |
| | `resizeObjects` | `sizes` (바뀐 카드 크기만, `null`이면 지움, [17.4](#174-화면)) |
| 호스트 → 웹뷰 | `init` | `languageSupported`, `canvasKind`(`code`·`markdown`), `layout`, `selectedKey` + 스냅숏(`text`, `model`, `dirtyKeys`) |
| | `documentChanged` | 스냅숏 + `renamedKey`(카드 안 편집으로 키가 바뀌었을 때 `{ from, to }`, 아니면 `null`) |
| | `externalLinks` | `importers`, `indexing` |
| | `focusObject` | `key`(선택 해제는 `null`). 소스 편집기의 커서가 옮겨 갔을 때, 다른 캔버스에서 이동해 왔을 때 |
| | `layoutReset` | 없음. 재정렬을 확인해 저장된 좌표를 지웠다. 웹뷰는 처음 배치로 다시 놓는다 |
| | `editObject` | `key`. 새로 만든 메모·표·Mermaid를 편집 상태로 연다 |

- 메시지 타입은 이 파일 하나에 둔다. 호스트는 웹뷰에서 받은 메시지를 zod로 검증한다(Meldrift와 같은 검증 방식).
- 테마 메시지는 없다. VS Code가 웹뷰 `body`에 붙이는 `vscode-light`·`vscode-dark`·`vscode-high-contrast` 클래스와 `--vscode-*` CSS 변수로 맞춘다.
- 웹뷰가 숨겨지면 내용이 사라지므로(`retainContextWhenHidden: false`) 호스트는 다음 `ready`까지 `focusObject`를 보류하고, `ready`마다 `init`과 `externalLinks`를 다시 보낸다.

---

## 12. 프로젝트 구조

```text
Meldrift-code/
├─ package.json                      확장 매니페스트 (customEditors, commands)
├─ esbuild.mjs                       번들 2개: extension(Node CJS), webview(브라우저 ESM, 코드 분할. Mermaid는 `dist/webview/chunks/`에서 필요할 때 읽는다)
├─ src/
│  ├─ extension/
│  │  ├─ extension.ts                activate, 명령·편집기 등록
│  │  ├─ CodeCanvasEditorProvider.ts 세션 목록, 탭 이동(openLink)
│  │  ├─ CodeCanvasSession.ts        문서 1개 ↔ 웹뷰 1개: 분해, 메시지, 선택
│  │  ├─ webview-html.ts             CSP·nonce가 붙은 웹뷰 HTML
│  │  ├─ editor/SourceEditor.ts      옆 소스 편집기 열기·이동·강조, 커서 추적
│  │  ├─ languages/
│  │  │  ├─ language-adapter.ts      인터페이스, 어댑터 목록, 언어 ID·확장자로 찾기
│  │  │  ├─ workspace-paths.ts       경로 끝 비교, 가까운 파일 고르기
│  │  │  ├─ typescript/              typescript-source.ts, typescript-objects.ts, typescript-relations.ts,
│  │  │  │                           typescript-imports.ts, typescript-exports.ts, typescript-adapter.ts
│  │  │  ├─ tree-sitter/             tree-sitter-runtime.ts, syntax-tree.ts, syntax-relations.ts
│  │  │  ├─ java/                    java-source.ts, java-objects.ts, java-relations.ts, java-imports.ts,
│  │  │  │                           java-exports.ts, java-adapter.ts
│  │  │  ├─ csharp/                  csharp-*.ts (java/와 같은 6개)
│  │  │  └─ python/                  python-*.ts (java/와 같은 6개)
│  │  ├─ links/ImportIndex.ts
│  │  └─ layout/LayoutStore.ts
│  ├─ shared/
│  │  ├─ code-objects.ts             타입·키 규칙·커서 위치의 카드 찾기
│  │  ├─ canvas-layout.ts            카드 크기, 영역, 처음 배치, 빈자리 배치, 좌표 승계
│  │  └─ protocol.ts                 메시지 타입·검증
│  └─ webview/
│     ├─ main.tsx
│     ├─ styles.css                  Tailwind 4 + VS Code 테마 변수
│     ├─ vscode-api.ts               acquireVsCodeApi 래퍼
│     ├─ useHostMessages.ts
│     └─ features/
│        ├─ board/                   CodeWorkspace.tsx (허브), BoardCanvas.tsx, BoardRelationsLayer.tsx,
│        │                           CanvasToolbar.tsx, canvas-cards.ts, relation-path.ts, relation-route.ts, relation-spread.ts, useRelationRoutes.ts,
│        │                           useCardPositions.ts
│        ├─ cards/                   ObjectCard.tsx, FrameCard.tsx, RegionCard.tsx
│        └─ viewport/                useBoardZoom.ts, useBoardScroll.ts, useBoardPinchZoom.ts, wheel-delta.ts,
│                                    BoardZoomControl.tsx
└─ tests/                            vitest: 분해·관계·export·커서 위치의 카드·배치·좌표 승계·관계선 경로,
                                     언어별 import 해석(tests/fixtures/의 작은 예제 프로젝트)
```

- 이름과 구조는 Meldrift와 맞춘다(`Board*` 이름, `features/<기능>/` 폴더, 허브 컴포넌트 1개).
- 기술 스택: TypeScript, React 19, Tailwind CSS 4, react-rnd(카드 이동, Meldrift와 같음), typescript(구문 파서, 확장 호스트에 번들), web-tree-sitter + 문법 wasm 3개(Java·C#·Python 구문 파서), zod, esbuild, vitest, `@vscode/test-electron`(통합 테스트), `@vscode/vsce`(패키징).

### 12.1 Meldrift 코드 재사용

| 대상 | 방식 |
| --- | --- |
| `useBoardZoom`, `useBoardScroll`, `useBoardPinchZoom`, `wheel-delta` | 거의 그대로 복사한다. React만 의존한다. 저장 키와 카드 선택자 이름 정도만 맞춘다 |
| `getCardCornerAnchor`·`getCornerLinkPath`(`core/cards.ts`), `board-scatter` 간격 규칙, `focusMemoById` 이동 | 규칙을 옮겨 새로 작성한다 |
| `BoardWorkspace`, `BoardSplitLayout`, 카드 4종, 저장 계층(SQLite·IndexedDB), 협업 | 쓰지 않는다. 메모·이미지·표·Mermaid·저장소에 묶여 있다 |

Meldrift 패키지는 배포하지 않는 workspace 패키지라 다른 레포에서 import할 수 없다. v1은 복사한다. 양쪽에서 같은 코드를 계속 고치게 되면 meldrift-engine의 패키지로 빼는 방법이 있다.

---

## 13. 구현 단계

**Phase 0 — PoC** ([1.1](#11-확인한-것과-추정)의 PoC 항목 해소)

1. Custom Editor + React 웹뷰 + 옆 소스 편집기 띄우기
2. 웹뷰에서 트랙패드 핀치 동작
3. 3,000줄 파일에서 입력 중 캔버스 갱신 지연

**Phase 1 — v1 (TS/JS·React)**

- 오브젝트 분해(프레임·함수·상태·엔티티·import)와 파일 안 관계
- import 색인, importer 카드, 외부연결 카드 이동
- 소스 편집기 연동(카드 → 소스 이동·강조, 커서 → 카드 선택)
- 선택 피드백, 처음 배치, 좌표 저장
- Meldrift 레포 자체를 시험 대상으로 쓴다

**Phase 2 — 편의 기능**

- 진단(오류)을 카드에 표시 (`languages.getDiagnostics`)
- 관계 기준 자동 정렬

**Phase 3 — tree-sitter 공통 기반 + Java** (2026-12-12 구현)

1. PoC: 문법 wasm 로드(ABI), 1,000줄 파일 파싱 시간, `startIndex` 단위, esbuild 번들 동작([1.1](#11-확인한-것과-추정)). 하나라도 막히면 다음 단계 전에 방식을 다시 정한다
2. 공통 변경: `LanguageAdapter`(`prepare`, `WorkspaceIndex`, `resolveImport`가 목록을 돌려줌, `fileExtensions`, `indexExclude`), `ImportTarget.uris`, 여러 대상 Quick Pick, 매니페스트에 언어 추가. TS 어댑터는 동작이 바뀌지 않게 맞춘다
3. Java 어댑터와 테스트(문자열 예제 + `tests/fixtures/` 예제 프로젝트), 실제 Java 프로젝트로 확인

**Phase 4 — C#**: 색인 1단계(타입 선언), C# 어댑터와 테스트 (2026-12-12 구현)

**Phase 5 — Python**: Python 어댑터와 테스트 (2026-12-12 구현)

---

## 14. 위험과 대응

| 위험 | 대응 |
| --- | --- |
| 큰 컴포넌트에서 카드가 너무 많다 (`BoardWorkspace`는 130장이 넘는다) | 관계선은 선택한 것만 그린다. 프레임 접기, 영역 접기 |
| 입력 중 커서가 움직일 때마다 캔버스가 따라 움직여 산만하다 | 200ms 묶음, 카드가 이미 화면 안이면 스크롤하지 않는다 |
| 캔버스 탭과 소스 편집기 탭이 따로 닫힌다 | 카드를 누르면 소스 편집기를 다시 연다 |
| 숨긴 웹뷰의 메모리 | `retainContextWhenHidden`을 끄고, 뷰포트는 `LayoutStore`, 선택은 세션에서 `init`으로 되살린다 |
| 큰 레포의 import 색인 비용 | 백그라운드·변경분 갱신, 파일 수 상한 설정 |
| 별칭 경로·모노레포의 import 미해결 | 파일마다 가장 가까운 tsconfig를 쓰고, 미해결 import는 이동 불가 카드로 표시 |
| `web-tree-sitter`와 문법 wasm의 ABI·형식이 맞지 않을 수 있다 | 지금 버전은 확인했다([1.1](#11-확인한-것과-추정)). 문법 패키지를 올릴 때 다시 확인한다. 안 맞으면 버전을 맞추거나 tree-sitter CLI로 wasm을 직접 빌드한다(emscripten 또는 Docker 필요) |
| C# 문법 wasm이 7.25 MB다 | C# 파일을 처음 열 때만 불러온다. VSIX 크기 증가는 받아들인다 |
| wasm 파싱이 느려 큰 레포 색인이 오래 걸린다 | 백그라운드·50개마다 양보는 같다. Node 측정에서 파일 700여 개 색인이 2초 안이었다([1.1](#11-확인한-것과-추정)). C#은 파일을 두 번 읽지만(1·2단계) eShop 497개가 0.3초였다 |
| 문법 패키지의 install 스크립트(네이티브 빌드) | `--ignore-scripts`로 설치하고 wasm만 쓴다 |
| 엔티티 판정이 휴리스틱이다(필드만 있는 클래스, 애너테이션·상속 목록) | 틀려도 카드 색과 프레임 여부만 다르고 관계는 같다. 목록은 쓰면서 늘린다 |
| Python은 동적 타입이라 관계가 빠진다 | 받는 쪽을 모르는 호출은 잇지 않는다. 잘못 잇는 것보다 빠지는 쪽을 택한다 |
| Java 비표준 소스 배치, C# `global using`은 해석되지 않는다 | 외부 카드로 보인다. [16.2](#162-아직-하지-않음)에 남긴다 |
| getter·setter가 많은 Java 클래스는 카드가 많다 | 관계선은 선택한 것만 그린다. 프레임 접기(미구현) |

---

## 15. 결정 사항

### 15.1 확정 (2026-12-11)

| 항목 | 결정 | 반영 위치 |
| --- | --- | --- |
| `useEffect` | 카드로 만들고, 어떤 오브젝트가 바뀔 때 발동하는지 `trigger` 관계로 표시한다 | [4.1](#41-종류), [4.3](#43-키-규칙), [4.4](#44-관계) |
| 코드 편집 | 블록 편집기를 없애고 옆 편집기 그룹의 VS Code 기본 편집기에서 한다. 카드를 누르면 그 소스로 이동해 강조한다 (2026-12-12) | [7장](#7-소스-편집기-연동-sourceeditor) |
| 좌표 저장 위치 | 개인 저장소(`workspaceState`) | [10장](#10-좌표-저장-layoutstore) |
| 외부 패키지 import | 모듈마다 카드 1장 | [4.1](#41-종류), [5장](#5-외부연결-카드와-이동) |
| 최상위 상수·zod 스키마 | 카드로 만든다 (상수 / 엔티티) | [4.1](#41-종류) |
| 다른 캔버스로 이동 | 새 탭 | [5.2](#52-인터랙션) |
| Java·C#·Python | 대상 언어에 Python을 더한다. 세 언어 모두 tree-sitter(WASM) 구문 파서로 TS와 같은 카드·관계를 만들고, 언어 서버(DocumentSymbol·Call Hierarchy)는 쓰지 않는다 (2026-12-12) | [9.2](#92-tree-sitter-공통-기반)~[9.5](#95-python) |
| 마크다운 | `.md` 파일을 캔버스로 연다. 원본은 `.md` 파일, 편집은 옆 VS Code 편집기와 캔버스 카드 양쪽에서 한다. 캔버스에서 새 메모·표·Mermaid·이미지 만들기, 카드 삭제·크기 조절, 순서 변경을 할 수 있고, 순서를 바꾸면 하위 섹션도 함께 옮긴다 (2026-12-13) | [17장](#17-마크다운-캔버스-설계안-2026-12-13) |

### 15.2 확정 사항에 따라 설계에서 정한 것

| 항목 | 내용 | 이유 |
| --- | --- | --- |
| props 카드 | 프레임의 매개변수를 카드로 만든다 | useEffect 의존성이 props인 경우가 많다(`useBoardScroll.ts`는 3개 모두). 카드가 없으면 발동 관계를 그릴 수 없다 |
| 프레임 안 파생 값 | 훅이 아닌 일반 `const`는 카드로 만들지 않는다. useEffect 의존성이 이 값이면 툴팁에 이름만 보여준다 | 최상위 상수만 카드로 지정됐고, 파생 값까지 카드로 만들면 큰 컴포넌트의 카드 수가 크게 늘어난다 |

---

## 16. 구현 현황 (2026-12-12)

### 16.1 구현함

- 확장 호스트: Custom Editor 등록, 분해(프레임·함수·useEffect·상태·props·상수·엔티티·import), 파일 안 관계, import 색인과 importer 카드, 탭 이동(새 탭, 열린 캔버스면 `focusObject`), 좌표·뷰포트 저장
- 소스 편집기 연동(`SourceEditor`): 캔버스를 열 때 옆 그룹에 기본 편집기 열기, 카드 → 소스 이동·범위 강조, 커서 → 카드 선택, 선택 상태를 세션에서 보관 (2026-12-12, 블록 편집기·코드 패널·분할선·좁은 화면 전환은 삭제)
- 카드 종류·export 배지, 프레임의 return 카드와 프레임 안 나머지 코드의 관계
- Import · Internal · Export 3개 영역(영역 드래그 포함), export 카드와 `export`·importer 관계, 좌표 저장 키 v2
- 웹뷰: 캔버스(패닝·줌·핀치, 카드·프레임·영역 드래그, 관계선과 범례, 전체 관계 토글, 색인 중 표시), 선택·hover·미저장 피드백
- 재정렬(2026-12-12): 도구줄 `Rearrange`, 호스트 확인 모달, 저장 좌표 삭제 후 처음 배치. 웹뷰 쪽은 Chromium에서 가짜 호스트로, `LayoutStore.resetPositions`는 단위 테스트로 확인했다. VS Code의 확인 모달은 직접 확인하지 않았다
- 측정: Meldrift `BoardWorkspace.tsx`에서 카드 157장(export 3장 포함), 분해·export·관계·처음 배치까지 약 23ms, 카드 겹침 0, 영역 겹침 0
- Java·C#·Python 어댑터(2026-12-12): tree-sitter 공통 기반([9.2](#92-tree-sitter-공통-기반)), 언어별 분해·관계·export·import 해석([9.3](#93-java)~[9.5](#95-python)), C# 타입 선언 색인, `ImportTarget.uris`와 여러 대상 Quick Pick, 매니페스트 언어 추가. 테스트는 언어별 문자열 예제와 `tests/fixtures/python-project`. 실제 소스(JDK `java.base`, Python 3.13 표준 라이브러리, C# MediatR·eShop)로 Node에서 분해·색인을 확인했다([1.1](#11-확인한-것과-추정))

- 마크다운 캔버스 1단계(2026-12-13, [17장](#17-마크다운-캔버스-설계안-2026-12-13)): 분해·키, 카드 표시(메모·Mermaid·표·이미지), 처음 배치, `attach` 관계선, 메모 카드 안 편집, 새 메모, 삭제, 하위 섹션을 함께 옮기는 순서 변경. 글자 바꾸기 계산은 단위 테스트로, 웹뷰는 Chromium 가짜 호스트로 편집·제목 변경(편집기 유지)·새 메모·순서 변경·`Ctrl+D` 삭제 메시지를 확인했다. 실제 `.md` 209개(섹션 1,764, 첨부 561)에서 키 중복·범위 오류 0건, 순서 변경 왕복과 카드마다 삭제 계산이 모두 성공, 파일당 분해 최대 0.5ms
- 표·Mermaid 카드 안 편집과 75px 모서리 연결(2026-12-13, [17.5](#175-카드-안-편집)·[17.8](#178-75px-모서리-연결)): `editAttachment`·`moveAttachment`, Meldrift 모서리 배치·연결선, 마크다운 카드 좌표·크기 승계 보강, 표를 `@meldrift/table-engine`으로 그림. 글자 바꾸기·모서리 판정·연결선 경로·표 변환·승계는 단위 테스트로 확인했다. 따로 띄운 VS Code에서 확인한 것: 첫 배치(오른쪽 위·오른쪽 아래, 99px 간격)와 화살표 없는 꺾인 연결선, 표 더블클릭 편집(셀 고침·행 추가가 파일에 반영, 정렬 유지, `Esc` 두 번), Mermaid 편집 패널(원문 고침이 파일에 반영, 카드 크기 맞춤, 닫기), 표를 다른 메모 모서리에 놓으면 파일에서 그 섹션으로 옮겨지고 선택·좌표 유지, 영역 밖에 놓으면 파일 그대로, 옆 편집기 `Cmd+Z` 한 번에 되돌아감, 도구줄 새 표가 빈 모서리에 놓이고 바로 편집됨, 다시 연 뒤 좌표·크기 유지. 표 엔진은 Meldrift 레포의 같은 판(0.4.0)을 별칭으로 묶어 확인했다(2026-12-14 이 레포에 설치한 뒤 typecheck·build 통과)
- 마크다운 캔버스 추가(2026-12-13): 새 표·Mermaid·이미지(`createAttachment`), 카드 크기 조절(`resizeObjects`, `CanvasLayout.sizes`), 영역 상자 제거. 넣을 자리·이미지 경로 인코딩·크기 저장은 단위 테스트로 확인했다. 따로 띄운 VS Code(Extension Development Host, 원격 디버깅으로 웹뷰 조작)에서 확인한 것: ESM 웹뷰와 Mermaid 청크 로드, 표·Mermaid·이미지 카드 표시, 메모 카드 안 편집이 옆 편집기에 반영됨, 표·Mermaid·이미지 추가(이미지는 VS Code 간이 파일 창으로 고름)와 추가 뒤 선택, 메모·표·Mermaid·이미지 크기 조절(표 최소 크기, 이미지 그림 비율, Mermaid 다시 맞춤), 다시 연 뒤 크기 유지, 영역 상자 없음
- 관계선 경로(2026-12-14, [6장](#6-캔버스) 관계선 경로): 카드마다 8곳 연결점, 불이 들어온 카드(선택한 카드와 그 관계 카드)와 끝점 카드를 피하고 나머지 카드는 값을 더해 지나가는 직각 경로(A*), 짧은 관계부터 차례로 찾으며 다른 선과 겹치는 줄·연결점에 값을 더함, 한 카드의 같은 쪽으로 함께 드나드는 선은 합쳐 두 카드 사이 가운데에서 갈라지게 함, 같은 줄에 겹친 구간 벌리기, 경로를 찾은 선은 선택하지 않은 카드 위에 그림, 끄는 동안 평행이동과 한 번에 12개까지 다시 찾기. 직선·모서리 연결·선택하지 않은 카드 가로지르기·선택한 카드 돌아가기·모든 카드로 다시 찾기·프레임 빠져나가기·이전 규칙으로 그리기·출발 카드와 도착 카드가 모두 다른 선 피하기·출발 카드나 도착 카드가 같은 선 합치기, 구간 벌리기(엇갈리지 않는 순서, 출발 카드나 도착 카드가 같은 선은 그대로, 연결점에 붙은 구간은 그대로, 자리가 없으면 그대로)는 단위 테스트로 확인했다. 처음 배치·전체 관계·선택 없음에서 측정(Node): 선택한 카드와 끝점 카드를 지나는 선 0. 도착 카드가 다른 선끼리 같은 줄에서 겹친 길이 합(쌍마다 더함)은 겹침을 피하지 않을 때와 비교해 `BoardWorkspace.tsx` 5,924,898 → 16,942, `canvas-layout.ts` 1,687,804 → 1,663, `BoardCanvas.tsx` 1,392,454 → 3,641, `CodeWorkspace.tsx` 118,146 → 1,035. 남은 겹침은 주로 선이 많은 카드에서 나가는 선이 한 연결점을 함께 쓰는 구간이다. 계산 시간: 전체 관계 26~436ms, 선택한 카드의 관계만 5~128ms(가장 큰 값은 관계 91개인 카드), 끄는 동안 보통 카드는 한 번 움직일 때 약 1ms. 따로 띄운 VS Code에서 `CodeWorkspace.tsx`를 열어 선택한 카드 관계 5개·전체 관계 130개 모두 선택한 카드를 지나지 않고, 선이 선택하지 않은 카드 위에 보이고, 같은 카드로 들어가는 선이 합쳐지며, 선택한 카드를 끌어 놓은 뒤에도 선택한 카드를 지나는 선이 없는 것을 확인했다(끄는 동안에는 끝점이 움직이지 않은 선 3개가 놓을 때까지 그 카드 밑에 있었다). 합치기(2026-12-14 추가): 오른쪽 1장·왼쪽 4장에서 들어오는 선과 나가는 선 모두 한 줄기로 합쳐 가운데에서 갈라지는 것, 위쪽 카드 3장, 거리가 다른 카드는 무리마다 자기 가운데에서 갈라지는 것, 묶음이 아닌 선이 가운데에서 꺾는 것, 같은 쪽에 나가는 선과 들어오는 선이 함께 있으면 많은 쪽만 합치는 것, 출발 카드가 같은 선을 벌리지 않는 것은 단위 테스트로 확인했다. 합치기 전과 비교한 측정(Node, 처음 배치): 선택한 카드와 끝점 카드를 지나는 선은 그대로 0. 선택한 카드의 관계만 볼 때 선택하지 않은 카드를 지나는 선은 `BoardWorkspace.tsx` 69 → 22, `BoardCanvas.tsx` 30 → 18, `CodeWorkspace.tsx` 17 → 15로 줄고 `canvas-layout.ts`는 2 → 14로 늘었다. 전체 관계에서는 늘었다(예: `BoardWorkspace.tsx` 223 → 257. 추정 원인: 묶음의 연결점을 변 가운데로 고정해 돌아갈 길이 줄었다). 계산 시간은 비슷하다(전체 관계 21~424ms, 선택한 카드의 관계만 3~124ms). 따로 띄운 VS Code에서 함수 4개를 왼쪽에 세로로, 그 4개를 부르는 함수를 오른쪽에 놓아 선이 한 줄기로 합쳐져 두 카드 사이 가운데에서 갈라지는 것을 확인했다. 불이 들어온 카드 피하기(2026-12-14 사용자 지적으로 추가): 따로 띄운 VS Code에서 카드를 하나씩 모두 선택하며 불이 들어온 카드(선 자신의 끝점 제외)를 지나는 선을 셌다. 고치기 전 `CodeWorkspace.tsx` 50장 중 7장에서 47개 → 고친 뒤 0개, `BoardWorkspace.tsx` 154장 0개, `CodeWorkspace.tsx` 전체 관계 보기 0개. 선택한 카드의 관계만 볼 때 계산 시간 2~70ms(Node).

### 16.2 아직 하지 않음

- 모드 `1` 사각 다중 선택 이동, 프레임 접기, 영역 접기
- 외부 패키지 `Alt` + 이동의 정의 위치 이동
- [1.1](#11-확인한-것과-추정)의 PoC 항목: 트랙패드 핀치, 3,000줄 파일 체감 속도. VS Code에서 직접 확인해야 한다
- 소스 편집기 연동의 실제 동작(옆 그룹 열기, 스크롤 위치, 강조 색, 커서 추적 체감)은 VS Code에서 직접 확인하지 않았다
- `@vscode/test-electron` 통합 테스트, `vsce` 패키징 설정(`publisher`는 임시값 `meldrift`)
- Java·C#·Python 캔버스를 VS Code에서 직접 열어 보지 않았다(카드 표시, 여러 대상 Quick Pick, 색인 감시, 문법 wasm을 `dist/grammars/`에서 불러오는지)
- C# `global using`·암시적 using, Java 비표준 소스 배치의 import 해석. eShop은 `global using`을 쓰는 파일이 24개라 내부 연결이 적게 잡혔다
- 구문만으로 구분할 수 없는 이름: C# `OrderStatus = OrderStatus.Submitted`의 오른쪽(타입인지 속성인지)은 속성 `read`로 잇는다
- 마크다운 캔버스에서 VS Code로 직접 확인하지 않은 것: 삭제 확인 모달, 웹뷰 안 `Cmd+Z`·복사·붙여넣기, macOS 기본 파일 창으로 이미지 고르기, 표 엔진의 열·행 끌기와 셀 범위 선택, Mermaid 그림 위 노드 끌기·이름 고치기
- 마크다운 2단계([17.1](#171-범위)). 편집 중 글자를 끌어 선택할 때 보드가 따라 스크롤하는 것을 막는 Meldrift 처리(`useBoardScroll`의 `cardEditing`)는 옮기지 않았다

---

## 17. 마크다운 캔버스 (설계안, 2026-12-13)

`.md` 파일을 Meldrift 보드처럼 연다. 섹션은 메모 카드, Mermaid·표·이미지는 첨부 카드가 된다. 원본은 `.md` 파일이고, 고치는 곳은 두 군데다: 옆 VS Code 편집기와 캔버스의 카드. 캔버스에서 새 메모·표·Mermaid·이미지를 만들고, 카드를 지우고, 섹션 순서를 바꾸고, 첨부를 다른 메모 모서리로 옮겨 다른 섹션에 넣을 수 있다. 캔버스에서 한 일은 카드 이동·크기 조절을 빼면 모두 파일 글자를 바꾸는 `WorkspaceEdit`이다. 파일은 저장하지 않고, 되돌리기는 옆 편집기의 `Cmd+Z`다.

### 17.1 범위

| 단계 | 내용 |
| --- | --- |
| 1 | 카드 분해와 표시(메모·Mermaid·표·이미지), 소스 편집기 연동, 메모·표·Mermaid 카드 안 편집, 새 메모·표·Mermaid·이미지, 카드 삭제, 카드 크기 조절, 순서 변경, 75px 모서리 연결 |
| 2 | `.md` 사이 링크를 외부연결 카드로: `[글](./other.md)` → import 카드, 이 파일을 링크하는 `.md` → importer 카드 |

- 쓰지 않는 것: Meldrift의 저장 계층·협업·AI·이미지 업로드, 메모 색.

### 17.2 카드 분해

Meldrift `parseMarkdownToSections`(`board-data/board-markdown-import.ts`) 규칙을 옮긴다. 같은 파일을 Meldrift에서 가져올 때와 같은 카드가 나온다.

| 카드 | 대상 | 소스 범위 |
| --- | --- | --- |
| 메모 | ATX 제목(`#`~`######`)부터 다음 제목 앞까지 1장. 첫 제목 앞의 글도 1장 | 섹션 첫 줄부터 마지막 내용 줄 끝까지(뒤의 빈 줄 제외) |
| Mermaid | 내용이 있는 닫힌 ` ```mermaid ` 블록 | 여는 줄부터 닫는 줄까지 |
| 표 | GFM 표(머리 줄 + 구분 줄 + 행) | 표 줄 전체 |
| 이미지 | 앞뒤가 빈 줄(또는 제목·문서 끝)이고 이미지 문법만 있는 줄 | 그 줄 |

- 첨부는 자기 섹션의 메모 카드에 붙는다. 메모 카드에는 첨부를 뺀 글만 보인다. 캔버스에서 첨부를 다른 메모 모서리 75px 안에 놓으면 그 메모 섹션으로 옮긴다([17.8](#178-75px-모서리-연결)).
- Mermaid가 아닌 코드 블록과 내용 없는 Mermaid 블록은 메모 글에 남는다. Setext 제목(`===` 밑줄)은 제목으로 보지 않는다(Meldrift와 같다).
- 맨 앞의 YAML front matter(`---`로 시작해 닫는 `---`나 `...`가 있는 것)는 카드로 만들지 않는다. 옆 편집기에서만 고친다.
- Meldrift 가져오기의 제한(섹션 100개, 메모당 첨부 4개, 2MB, 표 20열·100행)은 두지 않는다.
- 섹션의 "본문"은 섹션 첫 줄부터 마지막 내용 줄 끝까지, "간격"은 그 뒤의 줄바꿈과 빈 줄이다. 첫 섹션 앞의 front matter와 빈 줄은 어느 섹션에도 넣지 않는다.

### 17.3 키와 범위

- 메모 키는 제목 경로다: `section:설치/macOS`. 첫 제목 앞의 글은 `section:`. 같은 경로가 겹치면 `#2`를 붙인다([4.3](#43-키-규칙)).
- 첨부 키는 메모 키 뒤에 섹션 안 종류별 순서를 붙인다: `section:설치/mermaid#1`, `…/table#1`, `…/image#1`.
- 메모의 `range`는 섹션 본문, `nameRange`는 제목 글자(제목이 없으면 첫 줄)다. 제목만 바꾸면 본문 서명이 같으므로 좌표 승계 규칙([4.3](#43-키-규칙))으로 새 키가 좌표를 이어받는다. 첨부 키도 메모 키를 따라 바뀌고 같은 규칙으로 좌표를 이어받는다.
- 첨부 번호는 섹션 안 순서라, 앞 첨부를 지우거나 다른 섹션으로 옮기거나 사이에 새 첨부를 넣으면 남은 첨부의 키가 바뀐다(`table#2` → `table#1`). 그래서 마크다운 카드는 키가 그대로여도 내용 서명이 바뀌었으면, 내용 서명이 같은 이전 카드의 좌표·크기를 받는다(코드 카드는 지금 규칙 그대로). 내용이 같은 이전 카드가 없으면(그 카드를 고친 것) 자기 좌표를 둔다.
- `CodeObject.markdown`에 카드 내용을 담는다: 메모는 글(첨부를 뺀 마크다운)과 제목 단계, Mermaid는 원문, 표는 열 이름·정렬·행, 이미지는 대체 글·주소·웹뷰 URI.

### 17.4 화면

- 영역: 그리지 않는다. Internal·Import·Export 영역 상자는 코드 캔버스에만 있다. 가져오기 색인도 만들지 않는다.
- 처음 배치: 메모를 문서 순서대로 가로로 놓고, 일정 폭을 넘으면 다음 줄로 넘긴다. 첨부는 Meldrift 가져오기(`computeSectionLayout`)처럼 자기 메모 모서리에 놓는다: 1장은 오른쪽 위, 2장은 오른쪽 위·아래, 3장은 오른쪽 위·왼쪽 아래·오른쪽 아래, 4장은 네 모서리. 메모와 24px 띄운다. 아래 모서리 카드는 메모 아래 끝에 맞추되, 같은 쪽 위 카드와 99px(75 + 24) 이상 띄운다(위 카드가 아래 모서리 영역에 걸리지 않게 하는 Meldrift 간격). 5장째부터는 오른쪽 아래 카드 밑에 24px 간격으로 쌓는다.
- 새로 생긴 카드는 문서에서 바로 앞 카드 근처의 빈자리에 놓는다([6장](#6-캔버스)). 새 첨부는 먼저 자기 메모의 빈 모서리 자리(오른쪽 위 → 오른쪽 아래 → 왼쪽 위 → 왼쪽 아래)를 찾고, 다 차 있으면 이 규칙을 따른다.
- 크기는 Meldrift와 같다. 메모는 폭 400px, 높이는 Meldrift `estimateMemoCardHeight` 추정값(200~1200px)이고 넘치면 카드 안에서 스크롤한다. Mermaid는 480×360, 표는 Meldrift `fitTableToContent`의 카드 크기(열 너비·행 높이를 내용에 맞추고 표 엔진의 행 선택 칸·도구줄·머리 줄 자리를 더한 크기, 최소 360×128), 이미지는 400×300 칸 안에 비율을 지켜 맞춘다(그림 크기를 읽기 전에 카드 크기를 정해야 해서 칸을 고정한다). 사용자가 바꾼 크기가 있으면 그 크기를 쓴다.
- 크기 조절: Meldrift와 같이 선택한 카드의 모서리·변을 끌어 바꾼다. 편집 중인 메모도 된다.
  - 최소 크기: 메모 45×45, Mermaid 180×180, 이미지 48×48. 표는 Meldrift `getTableCardMinWidth`·`getTableCardMinHeight`(폭은 360과 `42 + 열 수 × 80` 중 큰 값, 높이는 모든 행이 보이는 높이).
  - 이미지는 그림을 읽은 뒤 그림 비율을 지키며 바뀐다(Meldrift와 같다). 읽기 전에는 비율을 고정하지 않는다.
  - 메모 글이 카드보다 길면 카드 안에서 스크롤한다. 표는 표 엔진이 카드 폭에 맞춘다. Mermaid는 카드에 맞춰 그린다.
  - 바꾼 크기는 파일이 아니라 좌표와 같은 레이아웃 저장소에 카드 키별로 둔다([10장](#10-좌표-저장-layoutstore)의 `sizes`). 끄는 동안은 웹뷰 안에서만 바꾸고, 놓을 때 `resizeObjects { sizes }`(위·왼쪽 변이면 `moveObjects`도)로 저장한다.
  - 키가 바뀌면(제목 변경) 좌표 승계와 같은 규칙으로 크기도 새 키로 옮긴다. `Rearrange`는 좌표만 처음 배치로 되돌리고 크기는 둔다.
- 표시:
  - 메모: `@meldrift/markdown-engine`의 `compileMarkdown`으로 HTML을 만들어 Meldrift 메모 스타일로 보여준다. 글 속 raw HTML은 글자로 바뀐다(확인함: `<script>`·`<img onerror>`가 이스케이프된다).
  - Mermaid: `@meldrift/diagram-engine`의 `createDiagramRenderer`. 편집하지 않을 때는 그림을 건드리지 못하게 막는다(`inert`, Meldrift `MermaidCard`와 같다).
  - 표: `@meldrift/table-engine`의 `createTable`(`markdown: true`, Meldrift `TableGrid`). 편집하지 않을 때는 `editable: false`로 그린다.
  - 이미지: 상대 경로는 확장이 웹뷰 URI로 바꾼다. `https`·`data` 주소는 그대로 쓴다. 그 밖의 주소는 그리지 않고 주소만 보인다.
- 관계선: 메모 → 첨부. 새 관계 종류 `attach`로, 회색 점선이다(Meldrift 코너 연결선은 검은 점선이지만 어두운 테마에서 보이지 않는다). 모양은 Meldrift 모서리 연결선이다([17.8](#178-75px-모서리-연결)): 화살표 없이 메모 모서리에서 직각으로 꺾여 카드 변의 중간점으로 들어가고, 카드가 메모와 겹치면 그리지 않는다. 첨부 관계는 선택과 상관없이 늘 그린다. 범례와 `All relations` 버튼은 두지 않는다.
- 선택해도 다른 카드를 흐리게 하지 않는다(Meldrift와 같다).
- 색: Meldrift 메모 기본색 `#fffadc`.

### 17.5 카드 안 편집

- **옆 편집기**: 코드와 같다([7장](#7-소스-편집기-연동-sourceeditor)). 카드를 누르면 그 섹션으로 이동·강조하고, 편집기 커서가 있는 카드를 선택한다.
- **메모**: Meldrift 3단계(`idle → selected → editing`)를 따른다. 메모를 더블클릭하거나 선택한 뒤 `Enter`를 누르면 편집 상태가 된다. `Esc`(편집기가 먼저 쓰지 않은 것)나 바깥 클릭으로 끝낸다.
  - 편집기는 `markdown-engine`의 `createEditor`다. 처음 내용은 메모 글이고, 바뀔 때마다 `getMarkdown()`으로 마크다운을 얻는다. 서식 도구줄은 두지 않고 엔진 단축키를 쓴다.
  - 바뀐 내용은 300ms 모아 확장에 보낸다(`editSection`). 확장은 섹션 본문을 "새 글 + 첨부 원문"으로 바꾼다. 첨부가 없으면 본문만 새 글이 된다. 섹션 뒤의 간격은 그대로 둔다.
  - 첨부가 글 사이에 있던 메모(글 → 표 → 글)를 고치면 그 섹션은 "글 → 첨부" 순서가 되고, 글과 첨부, 첨부와 첨부 사이는 빈 줄 하나가 된다. Meldrift가 보드를 마크다운으로 쓸 때와 같은 순서다.
  - 파일의 줄 끝이 CRLF면 보내온 글의 줄 끝도 CRLF로 바꾼다.
  - 글이 비면 보내지 않는다(지우기는 삭제로 한다). 바뀐 결과가 지금 파일과 같아도 쓰지 않는다.
  - 고친 뒤 확장은 같은 시작 위치의 메모를 다시 찾는다. 제목이 바뀌어 키가 바뀌면 `documentChanged`의 `renamedKey { from, to }`로 알리고, 웹뷰는 같은 메시지 안에서 편집 상태·선택·좌표를 새 키로 옮긴다(편집기를 다시 만들지 않는다). 쓴 글이 한 메모에 다 들어가지 않으면(글 속에 제목을 넣어 섹션이 나뉨) 또는 그 위치에 메모가 없으면(제목을 지워 앞 섹션과 합쳐짐) `to`가 `null`이고 웹뷰는 편집을 끝낸다. 웹뷰가 옛 키로 보낸 편집은 확장이 바뀐 키로 이어 준다.
  - 편집하는 동안 밖의 변경(옆 편집기 입력)으로 그 카드를 다시 그리지 않는다. 같은 섹션을 양쪽에서 동시에 고치면 섹션 단위로 나중에 쓴 쪽이 남는다. 편집을 끝내면 파일 내용으로 다시 그린다.
- **표**: 메모와 같이 더블클릭이나 `Enter`로 편집 상태가 되고, 표 엔진을 `editable: true`로 바꾼다(Meldrift `TableGrid`).
  - 마크다운 표 → 엔진 `TableSource`: 열 id `column-1`…, 행 id `row-1`…, 열 너비·행 높이는 Meldrift `fitTableToContent`로 내용에 맞춘다. 정렬(`:---` 등)은 열 id별로 기억해, 열을 옮겨도 따라가고 새 열은 정렬 없음이다.
  - 엔진이 알린 표를 300ms 모아 `editAttachment { key, content }`로 보낸다. 확장은 첨부 범위를 새 표 글로 바꾼다. 셀의 `|`는 `\|`로 쓰고 바로 앞 백슬래시는 두 배로 쓴다. GFM은 백슬래시를 둘씩 묶어 읽으므로 셀 `a\|b`를 `a\\|b`로 쓰면 셀이 둘로 갈린다(micromark·marked로 확인함). 읽을 때는 셀 안 `|` 앞 백슬래시 `2n+1`개를 `n`개로 되돌린다. 줄바꿈은 `<br>`(Meldrift `tableSourceToMarkdown`과 같다), 구분 줄은 정렬대로 `---`·`:---`·`---:`·`:---:`, 줄 끝은 파일을 따른다.
  - 엔진에서 바꾼 열 너비·행 높이는 마크다운에 저장할 곳이 없어 편집을 끝내면 내용 기준으로 다시 계산된다.
  - `Esc`: 셀 선택이 있으면 셀 선택만 풀고(엔진), 없으면 편집을 끝낸다(Meldrift와 같다). 편집 중에는 카드 삭제 단축키를 쓰지 않는다.
- **Mermaid**: 더블클릭이나 `Enter`로 편집 상태가 된다. Meldrift `useMermaidDiagram`·`MermaidEditorPanel`을 옮긴다.
  - 카드 안 그림에서 노드를 끌어 배치를 바꾸거나 고칠 수 있고(엔진 렌더러), 캔버스 오른쪽 위에 `Mermaid Editor` 패널(엔진 `createDiagramEditor`의 원문 편집기 + 도형 팔레트)이 열린다. 패널의 닫기, 패널 안 `Esc`(자동 완성이 먼저 쓰지 않은 것), 카드의 `Esc`, 바깥 클릭으로 끝낸다.
  - 원문이 바뀌면 300ms 모아 `editAttachment { key, content }`로 보낸다. 확장은 펜스의 여는 줄·닫는 줄은 그대로 두고 그 사이 줄만 바꾼다(펜스 문자와 길이 유지). 원문이 비면 쓰지 않는다(지우기는 삭제로 한다).
  - 편집 중에는 그림에 맞춰 카드 크기를 바꾼다(Meldrift `fitDiagramBounds`, 최소 180). 바뀐 크기·좌표는 크기 조절과 같이 저장한다.
  - 엔진 원문 편집기의 자동 완성 위치를 패널 아래로 묶는 Meldrift 설정(CodeMirror `tooltips`)은 옮기지 않는다(CodeMirror를 직접 의존성으로 두지 않기 위해).
- 표·Mermaid도 편집하는 동안 밖의 변경으로 그 카드를 다시 그리지 않는다(메모와 같다).
- **이미지**: 더블클릭하면 옆 편집기의 그 줄로 포커스를 옮긴다.
- 확장은 편집 메시지(`editSection`·`editAttachment`·`createSection`·`createAttachment`·`moveAttachment`·`deleteObject`·`reorderSections`)를 받은 순서대로 하나씩 처리한다.

### 17.6 새 카드와 삭제

- **새 메모**: 도구줄 `New memo`. 제목 `New memo`인 섹션을 만들고, 그 카드를 편집 상태로 열어 제목 글자를 선택해 둔다.
  - 메모(또는 그 첨부)를 선택했으면 그 메모의 하위 섹션들 뒤에 같은 단계 제목으로 넣는다. 첫 제목 앞의 글을 선택했으면 그 글 바로 뒤에 넣는다.
  - 선택이 없으면 파일 끝에 넣는다. 제목 단계는 문서에서 가장 높은 단계(없으면 `#`)다.
  - 앞 섹션과는 빈 줄 하나로 띄운다.
  - 확장은 만든 뒤 `documentChanged`를 먼저 보내고 `editObject { key }`로 편집을 시작하게 한다. 카드 자리는 처음 배치 규칙의 "새로 생긴 카드"와 같다.
- **새 표·Mermaid·이미지**: 도구줄 `Table`·`Mermaid`·`Image`. 메시지는 `createAttachment { afterKey, kind }`(`kind`: `table`·`mermaid`·`image`).
  - 넣는 곳: 메모를 선택했으면 그 섹션 본문 끝(첨부 뒤, 하위 섹션 앞), 첨부를 선택했으면 그 첨부 바로 뒤, 선택이 없으면 마지막 섹션 본문 끝(섹션이 없으면 파일 끝). 앞 내용과는 빈 줄 하나로 띄운다. 그래서 새 카드는 그 섹션 메모의 첨부가 된다.
  - 내용은 Meldrift 새 카드와 같다. 표는 머리 줄 `Column 1`·`Column 2`와 빈 행 2개, Mermaid는 `flowchart LR` / `A["Start"] --> B["Mermaid Card"]`.
  - 이미지: 확장이 파일 고르기 창(문서 폴더에서 시작, 그림 확장자만)을 띄우고, 고른 파일의 문서 기준 상대 경로로 `![파일 이름](경로)`를 넣는다. 경로 구분자는 `/`, 공백·괄호·`%`·`<`·`>`는 퍼센트 인코딩한다. 고르지 않으면 아무것도 하지 않는다. 워크스페이스 폴더와 문서 폴더 밖의 그림은 링크는 들어가지만 웹뷰가 읽을 수 없어 캔버스에 보이지 않는다.
  - 만든 뒤 `documentChanged`를 먼저 보내고 새 카드를 선택한다(`focusObject`). 표·Mermaid는 `editObject { key }`로 바로 카드 안 편집을 연다. 이미지는 선택만 한다.
- **삭제**: 선택한 카드 1장을 지운다. 도구줄 `Delete` 또는 Meldrift와 같은 단축키(macOS `Ctrl+D`, 그 밖의 OS `Delete`). 확장이 확인 모달을 띄운다(재정렬과 같다).
  - 메모: 그 섹션(본문과 첨부)만 지운다. 하위 섹션은 남아 앞 섹션 아래로 들어간다. 섹션 뒤의 간격도 함께 지우고, 마지막 섹션이면 앞 섹션 뒤의 간격을 지워 파일 끝 줄바꿈 상태를 지킨다.
  - 첨부: 그 줄들을 지운다. 앞뒤가 모두 빈 줄이면 빈 줄 하나를 함께 지운다.

### 17.7 순서 변경

- 도구줄 `Order` 버튼으로 Meldrift `MemoReorderPanel`(Memo Order)을 옮겨 연다. 목록은 문서 순서의 메모 카드다. 제목(없으면 글 앞부분)을 제목 단계만큼 들여 쓴다. 줄을 누르면 그 카드로 이동·선택한다.
- **하위 섹션은 함께 옮긴다.** 줄을 끌면 그 섹션과 바로 뒤의 더 낮은 단계 섹션들(다음 같은 단계 이상 제목 앞까지)이 한 덩어리로 움직인다. 놓을 자리는 덩어리 밖의 줄 사이다. 제목 단계는 바꾸지 않는다.
- 첫 제목 앞의 글은 맨 위에 고정한다. 제목이 없어 다른 곳에 놓으면 앞 섹션에 합쳐지기 때문이다.
- 놓으면 `reorderSections { keys }`로 메모 키 전체의 새 순서를 보낸다. 확장은 지금 메모 키와 같은 집합인지 확인하고, 다르면(그 사이 파일이 바뀜) 무시한다.
- 파일 쓰기: 섹션 본문만 새 순서로 옮기고, 섹션 사이의 간격은 제자리에 둔다. 그래서 빈 줄 모양과 파일 끝 줄바꿈 상태가 바뀌지 않는다. 바뀐 첫 섹션부터 마지막 섹션까지를 `WorkspaceEdit` 한 번으로 바꾼다(되돌리기 1번).
- 첨부는 섹션 본문에 들어 있으므로 함께 움직인다. 키가 그대로라 캔버스 좌표는 바뀌지 않는다.
- 캔버스에서 카드를 끌어 옮기면 좌표만 바뀌고 파일 순서는 바뀌지 않는다(Meldrift와 같다).

### 17.8 75px 모서리 연결

Meldrift 규칙(`@meldrift/core/cards`의 `cornerLinkRadius` 75): 메모의 네 모서리를 중심으로 반지름 75px 원과 카드 사각형이 닿으면(모서리와 사각형 사이 최단 거리 ≤ 75, `isCardWithinCornerRadius`) 그 모서리 영역 안이다. 메모와 겹쳐 놓아도 된다. 마크다운 캔버스에서는 첨부 소속이 파일 위치로 정해지므로, 놓는 자리로 파일을 바꾼다(2026-12-13 사용자 결정).

- 판단하는 때: 첨부 카드(표·Mermaid·이미지) 1장을 끌어 놓았을 때만. 메모를 끌어 다른 메모의 첨부 가까이 놓는 것, 처음 배치, 크기 조절로는 소속을 바꾸지 않는다(Meldrift는 늘 자리로 정하지만, 여기서 파일을 바꾸는 것은 첨부를 놓을 때뿐이다).
- 놓은 자리가 지금 메모의 모서리 영역 안이면 아무것도 바꾸지 않는다.
- 다른 메모의 모서리 영역 안이면 그 첨부 원문을 그 메모 섹션 본문 끝(그 섹션 첨부 뒤, 하위 섹션 앞)으로 옮긴다. 후보 메모가 여럿이면 카드에 가장 가까운 모서리의 메모, 거리가 같으면 문서 순서가 앞인 메모다.
  - 원래 자리는 첨부 삭제와 같은 규칙으로 지우고, 새 자리는 새 첨부와 같은 규칙(빈 줄 하나)으로 넣는다. 두 곳을 `WorkspaceEdit` 한 번으로 바꿔 되돌리기 한 번에 돌아간다.
  - 메시지는 `moveAttachment { key, toKey }`(`toKey`는 메모 키). 확장은 옮긴 뒤 `documentChanged`의 `renamedKey { from, to }`로 새 키를 알려 선택을 잇는다. 카드 좌표는 놓은 자리 그대로다(좌표 승계).
- 어느 메모의 모서리 영역에도 없으면 파일은 그대로 두고(원래 섹션 유지), 카드는 놓은 자리에 둔다. 연결선은 원래 메모에서 계속 그린다.
- Meldrift는 모서리마다 맨 앞 카드 1장만 붙지만(메모당 4장), 여기서는 장수를 제한하지 않는다. 파일의 한 섹션에 첨부가 여러 개 있을 수 있기 때문이다.
- 연결선(`attach`)은 첨부의 메모 모서리 중 카드에 가장 가까운 모서리에서 출발한다. 카드 쪽 끝점과 꺾는 규칙은 Meldrift `getCardCornerAnchor`·`getCornerLinkPath`와 같다. 75px 밖에 있어도 같은 규칙으로 그린다.
- 웹뷰 `src/webview/features/markdown/corner-links.ts`에 모서리 영역 판정과 후보 메모 고르기를 둔다(Meldrift `cards.ts`에서 복사). 연결선 경로는 `relation-path.ts`에 둔다.

### 17.9 구조

- 언어 어댑터 `markdownAdapter`(`src/extension/languages/markdown/`)를 더한다. `languageIds: ["markdown"]`, `fileExtensions: [".md"]`. 분해는 `extractCodeObjects`, 메모 → 첨부 관계는 `resolveLocalRelations`. import·export는 2단계 전까지 빈 목록이다.
  - `markdown-sections.ts`: 오프셋 범위가 있는 섹션 분해와 키.
  - `markdown-objects.ts`: 섹션 → 카드·관계.
  - `markdown-edits.ts`: 편집·새 메모·새 첨부·삭제·순서 변경을 글자 바꾸기(`{ range, text }`)로 계산한다. 지금 파일 글자만 보고 계산하므로 단위 테스트로 확인한다.
- `LanguageAdapter.canvasKind: "code" | "markdown"`. 웹뷰는 `init`의 `canvasKind`로 도구줄과 카드를 고른다.
- 모델(`code-objects.ts`):
  - `CodeObjectKind`에 `memo`·`mermaid`·`table`·`image`를 더한다.
  - `CodeRelationKind`에 `attach`를 더한다.
  - `CodeObject`에 `markdown: MarkdownContent | null`을 더한다.
- 배치(`canvas-layout.ts`): `LayoutCard.size`가 있으면 그 크기를 쓴다(마크다운 카드: 사용자가 바꾼 크기, 없으면 계산한 크기). 처음 배치에서 메모와 뒤따르는 첨부를 한 덩어리로 놓는다.
- 메시지([11장](#11-메시지-프로토콜-srcsharedprotocolts)):
  - 웹뷰 → 확장: `editSection { key, markdown }`, `editAttachment { key, content }`, `createSection { afterKey }`, `createAttachment { afterKey, kind }`, `moveAttachment { key, toKey }`, `deleteObject { key }`, `reorderSections { keys }`, `resizeObjects { sizes }`.
  - 확장 → 웹뷰: `documentChanged`에 `renamedKey`, `editObject { key }`.
  - 이미지의 웹뷰 URI는 확장이 모델을 만들 때 넣는다.
- 웹뷰: 허브 `CodeWorkspace`가 편집 상태를 갖는다. 카드 크기는 `useCardSizes`가 갖는다(`useCardPositions`와 같은 모양). `BoardCanvas`가 카드 종류에 따라 `ObjectCard` 또는 `MarkdownCard`를 그리고, 마크다운 캔버스에서는 영역 상자를 그리지 않는다. 마크다운 파일은 `src/webview/features/markdown/`에 둔다(`MarkdownCard`·`MemoEditor`·`MermaidDiagram`·`useMermaidDiagram`·`MermaidEditorPanel`·`TableGrid`·`table-source`·`corner-links`·`SectionOrderPanel`·`useSectionReorder`).
- 웹뷰 보안 정책: `img-src`에 `https:`를 더하고, 상대 경로 이미지를 위해 `localResourceRoots`에 워크스페이스 폴더와 문서 폴더를 더한다.
- `package.json`: 사용자 지정 편집기 선택자에 `*.md`, 열기 명령 조건에 `markdown`을 더한다. 의존성은 npm 공개 패키지 `@meldrift/markdown-engine`·`@meldrift/diagram-engine`·`@meldrift/table-engine`이다. 엔진 CSS는 `styles.css`에서 가져온다.
- Meldrift에서 복사([12.1](#121-meldrift-코드-재사용)):
  - `parseMarkdownToSections`와 표 파싱. 줄 대신 문서 오프셋 범위를 내도록 고친다.
  - `estimateMemoCardHeight`, `fitTableToContent`의 열 너비·행 높이 계산.
  - `MemoEditor`의 편집기 생성·커서 부분, `MemoCard`의 표시 부분, `MemoReorderPanel`·`useMemoReorder`, `useMermaidDiagram`·`MermaidEditorPanel`·`mermaid-layout`, `TableGrid`(터치 셀 선택 보완은 빼고), `table-fit`(`fitTableToContent`), `table-layout`(표 카드 최소 크기), `cards.ts`의 모서리 연결 함수.
  - 메모 CSS(`.memo-editor-content`).

### 17.10 구현 순서 (1단계)

1. 분해·키·범위, 글자 바꾸기 계산과 단위 테스트
2. 표시 카드, 처음 배치, `attach` 관계선
3. 카드 안 편집(`editSection`, `renamedKey`)
4. 새 메모·삭제(`createSection`, `deleteObject`, `editObject`)
5. 순서 변경(`reorderSections`)
6. 실제 `.md`로 확인: Meldrift·Meldrift-docs 문서, Chromium 가짜 호스트로 편집·순서 변경 메시지
7. 새 표·Mermaid·이미지(`createAttachment`), 카드 크기 조절(`resizeObjects`, `CanvasLayout.sizes`), 영역 상자 제거
8. 표·Mermaid 카드 안 편집(`editAttachment`), 75px 모서리 연결(`moveAttachment`, 모서리 배치·연결선), 마크다운 카드 좌표 승계 보강

### 17.11 위험

- `getMarkdown()`은 굵게·기울임 등 글자 서식의 문법(`__굵게__`)은 지키지만, 목록 기호 `*`는 `-`로 바꾼다(Chromium에서 확인함). 그 밖의 정리(빈 줄 등)는 확인 전이다. 고친 섹션만 다시 쓰므로 영향은 그 섹션에 그친다.
- 카드와 옆 편집기에서 같은 섹션을 동시에 고치면 섹션 단위로 나중 쪽이 남는다.
- 표·Mermaid를 카드에서 고치는 동안 옆 편집기에서 같은 섹션의 앞쪽에 같은 종류 첨부를 넣거나 지우면 첨부 번호가 밀려, 아직 보내지 않은 300ms 안의 고침이 다른 첨부에 쓰일 수 있다(추정, 확인 안 함). 확장은 카드가 보낸 옛 키를 이름이 바뀐 경우만 이어 주기 때문이다.
- Mermaid(`mermaid` 패키지와 zenuml·elkjs)는 한 번들로 묶으면 웹뷰 번들이 313KB에서 8.9MB가 된다. 그래서 웹뷰를 ESM 코드 분할로 빌드하고 `MermaidDiagram`을 `React.lazy`로 읽는다. 첫 번들은 400KB이고, Mermaid는 Mermaid 카드를 그릴 때만 읽는다. 모듈 스크립트와 청크를 읽도록 웹뷰 보안 정책의 `script-src`에 `cspSource`를 더했다. VS Code 웹뷰에서 모듈 스크립트와 Mermaid 청크 동적 import가 동작하는 것을 확인했다(2026-12-13).
