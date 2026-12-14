Feature: The comic page

  @REQ-010
  Scenario Outline: The comic page shows the comic and its panels
    Given I made <comic> from the article "https://example.com/article"
    When I open its comic page
    Then it shows the comic's title, its cover if it has one, and every panel with its image if it has one
    And each panel links to its panel page, which shows its captions and dialogue
    And on a wide screen the strip's hint for wide screens is shown

    Examples:
      | comic                                    |
      | a complete comic                         |
      | a comic without a cover or panel images  |
      | a one-panel comic                        |

  @REQ-103-1
  Scenario: The image format is a Comic settings choice I can change at any time
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page
    Then the "Comic settings" card offers "Image format": "Portrait and landscape", "Portrait only" or "Landscape only"
    When I save "Landscape only" as its image format and reload the page
    Then its image format is "Landscape only"
    When I save "Portrait only" as its image format and reload the page
    Then its image format is "Portrait only"

  @REQ-236-1
  Scenario: The comic's title is the comic page's only h1
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page
    Then the comic's title is the only level-1 heading, without a "Comic:" prefix, and no other heading repeats it
    And the document title is the comic's title followed by " · Tusch"

  @REQ-236-2
  Scenario Outline: The comic page's headings have no skipped level
    Given I made a comic from the article "<article>"
    When I open its comic page
    Then its cards are <cards>, each an h2, in that order
    And each character's name is an h3 in "Characters" and "Setting" an h3 in "Comic settings"
    And "Style" and "Source" are terms in a description list, not headings

    Examples:
      | article                                              | cards                                                          |
      | https://example.com/article                          | "Cover", "Comic settings", "Panels", "Pages" and "Characters" |
      | https://example.com/article/mock-error:no-characters | "Cover", "Comic settings", "Panels" and "Pages"                |

  @REQ-236-3
  Scenario: A comic with an empty title shows "Untitled comic"
    Given I made a comic from the article "https://example.com/article/mock-error:empty-title"
    When I open its comic page
    Then its level-1 heading is "Untitled comic" and the document title "Untitled comic · Tusch"
    And the page has no empty heading

  @REQ-297-1
  Scenario Outline: The comic page shows the panel and character counts
    Given I made a comic with <panels> panels from the article "<article>"
    When I open its comic page
    Then it says "<meta>" under the title, before the first card

    Examples:
      | panels | article                                               | meta                    |
      | 3      | https://example.com/article                           | 3 panels · 3 characters |
      | 1      | https://example.com/article/mock-error:one-character  | 1 panel · 1 character   |
      | 1      | https://example.com/article/mock-error:no-characters  | 1 panel                 |

  @REQ-297-2
  Scenario: A panel card shows its number, title and caption and line counts
    Given I made a comic with 4 panels from the article "https://example.com/article"
    And I removed the first caption of panel 1
    And I removed every caption and line of panel 3
    And I removed every line of panel 4
    When I open its comic page
    Then each panel card shows its number and title, and these counts:
      | panel | counts               |
      | 1     | 1 caption · 1 line   |
      | 2     | 2 captions · 2 lines |
      | 3     |                      |
      | 4     | 2 captions           |

  @REQ-297-3
  Scenario: A character shows how many panels it appears in
    Given I made a comic from the article "https://example.com/article"
    Then on its comic page each character says "Appears in 0 panels", as many as its thumbnails
    Given I generated an image for panel 1
    Then on its comic page each character says "Appears in 1 panel", as many as its thumbnails
    Given I generated an image for panel 2
    Then on its comic page each character says "Appears in 2 panels", as many as its thumbnails
