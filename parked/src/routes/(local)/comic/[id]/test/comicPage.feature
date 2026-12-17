Feature: The comic page

  @REQ-010
  Scenario Outline: The comic page shows the comic and its panels
    Given I made <comic> from the article "https://example.com/article"
    When I open its comic page
    Then it shows the comic's title, its cover if it has one, and every panel in the Pages card with its image if it has one
    And each panel links to its panel page, which shows its captions and dialogue

    Examples:
      | comic                                    |
      | a complete comic                         |

  @REQ-103-1
  Scenario: The image format is a Comic settings choice I can change at any time
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page
    Then the "Comic settings" card offers "Image format": "Portrait and landscape", "Portrait only" or "Landscape only"
    When I save "Landscape only" as its image format and reload the page
    Then its image format is "Landscape only"
    When I save "Portrait only" as its image format and reload the page
    Then its image format is "Portrait only"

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

  @REQ-297-3
  Scenario: A character shows how many panels it appears in
    Given I made a comic from the article "https://example.com/article"
    Then on its comic page each character says "Appears in 0 panels", as many as its thumbnails
    Given I generated an image for panel 1
    Then on its comic page each character says "Appears in 1 panel", as many as its thumbnails
    Given I generated an image for panel 2
    Then on its comic page each character says "Appears in 2 panels", as many as its thumbnails
