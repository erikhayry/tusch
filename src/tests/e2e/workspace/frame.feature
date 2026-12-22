Feature: The editor's frame

  A comic opens in a frame of its own instead of under the header: a left panel with the way
  back to the library, the title and the Pages and Cast tabs, and a right panel with Read and
  Export above whatever is selected (#794).

  @REQ-294-1
  Scenario: A comic has side panels instead of the header
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page, its first panel and its cast
    Then none has the header, and each has a left panel whose "Library" button takes me to my library
    And the left panel has "Settings", which opens Settings over the comic

  @REQ-236-1
  Scenario: The comic's title is the comic page's only h1
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page
    Then the comic's title, at the top of the left panel, is the only level-1 heading, and no other heading repeats it
    And the document title is the comic's title followed by " · Tusch"

  @REQ-794-1
  Scenario: The left panel has the Pages and Cast tabs
    Given I made a Pages comic from the article "https://example.com/article"
    When I open its first panel on a 1280 px wide screen
    Then the left panel has the tabs "Pages" and "Cast", with "Pages" chosen and listing "Cover and settings", the cover and every panel
    And "Cast" lists the characters and offers "New episode"

  @REQ-298-3
  Scenario: The workspace links to the reader
    Given I made a comic from the article "https://example.com/article"
    When I open its second panel on a 1280 px wide screen
    And I follow "Read" at the top of the right panel
    Then the comic's Reader opens

  @REQ-238-2 @slow
  Scenario: The Pages list keeps the current panel in view
    Given I made a comic from the article "https://example.com/article"
    And I added panels until it has 16
    When I open its last panel on a 1280 px wide screen
    Then the page doesn't scroll sideways
    And its row in the Pages list is in view and is the only one marked as the current panel

  @REQ-539-1 @slow
  Scenario: Only the panels' insides scroll
    Given I made a comic from the article "https://example.com/article"
    And I added panels until it has 16
    When I open its first panel on a phone and on a wide screen and scroll to the bottom
    Then the comic's title and "Library" are still at the top of the screen

  @REQ-900-1
  Scenario: The left panel's header is compact
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page on a 1280 px wide screen
    Then the top of the left panel has "Library", the comic's title, "Saved in this browser" and "Hide side panels"
    And it doesn't say "Generated"

  @REQ-900-2
  Scenario: The "Library" button names itself in a tooltip
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page on a 1280 px wide screen and move focus to "Library"
    Then a tooltip says "Library"

  @REQ-900-3
  Scenario: A long title stays on one line
    Given I wrote a comic myself titled "Ådalshändelserna och vägen till Lunde en lång dag i maj 1931"
    When I open its comic page on a 1280 px wide screen
    Then the title in the left panel is one line, cut short with "…", and a screen reader still hears all of it

  @REQ-900-4
  Scenario: The arrow keys move between the Pages and Cast tabs
    Given I made a Pages comic from the article "https://example.com/article"
    When I open its comic page on a 1280 px wide screen, move focus to "Pages" and press the Right arrow
    Then "Cast" is chosen and lists the characters

  @REQ-900-5
  Scenario: The Pages tab has no cast
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page on a 1280 px wide screen
    Then the Pages tab lists the cover and the pages, and no characters

  @REQ-900-6 @slow
  Scenario: "Add page" and "Settings" stay at the foot of the left panel
    Given I made a Pages comic from the article "https://example.com/article"
    And I added panels until it has 16
    When I open its comic page on a 1280 px wide screen and scroll the Pages tab to the top
    Then "Add page" and "Settings" are in view at the bottom of the left panel, below the list
    When I choose the Cast tab
    Then "Settings" is still at the bottom, and there is no "Add page"
