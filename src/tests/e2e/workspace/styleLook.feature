Feature: The editor dresses for the comic's style

  @REQ-827-1
  Scenario Outline: A comic in a style with a look of its own dresses the editor
    When I open a comic made in the "<style>" style on a 1280 px wide screen
    Then the canvas, the accent and the headings wear the "<style>" look, with the title in "<font>"

    Examples:
      | style                 | font          |
      | Manga                 | Reggae One    |
      | Noir                  | Special Elite |
      | Pop art               | Bangers       |
      | Watercolour storybook | Caveat Brush  |
      | Newspaper strip       | Abril Fatface |

  @REQ-827-2
  Scenario Outline: A comic in any other style keeps the neutral editor
    When I open a comic made in the "<style>" style on a 1280 px wide screen
    Then the editor has the neutral look

    Examples:
      | style   |
      | Webtoon |
      | Custom  |

  @REQ-827-3
  Scenario: Only the canvas is dark for a Noir comic, and the controls stay as they are
    Given I chose "Light" in the "Appearance" group in Settings
    When I open a comic made in the "Noir" style on a 1280 px wide screen
    Then the canvas is dark and the side panels are light
    And its buttons and the title field are in the app's own font

  @REQ-827-4
  Scenario: The look is turned off in Settings, at once and for later visits
    Given I open a comic made in the "Pop art" style on a 1280 px wide screen
    When I open Settings from the editor and switch off "Dress the editor in the comic's style"
    Then the editor has the neutral look
    When I reload the page
    Then the editor has the neutral look

  @REQ-827-6
  Scenario Outline: A <style> comic in <appearance> passes the accessibility check
    Given I chose "<appearance>" in the "Appearance" group in Settings
    When I open a comic made in the "<style>" style on a 1280 px wide screen
    Then the editor has no accessibility violations, with a panel selected and with focus on it

    Examples:
      | style | appearance |
      | Noir  | Light      |
      | Noir  | Dark       |
      | Manga | Dark       |

  @REQ-827-7
  Scenario: The Reader never changes
    Given I open a comic made in the "Pop art" style on a 1280 px wide screen
    When I read it from the editor
    Then the Reader has the neutral look

  @REQ-827-8
  Scenario: On a phone the page stays plain, with the accent and the headings dressed
    When I open a comic made in the "Pop art" style on a 390 px wide screen
    Then the title is in "Bangers" and the page behind the comic is plain

  @REQ-827-9
  Scenario: The switch is in Swedish too
    When I open Settings in Swedish
    Then it has the switch "Klä redigeraren i seriens stil", turned on
