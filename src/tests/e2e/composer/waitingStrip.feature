Feature: A comic strip to read while a comic is written

  @REQ-823-1
  Scenario: The strip takes the styles' place while the comic is written
    When I start making a comic from the article "https://example.com/article"
    Then a strip of four panels shows where the comic styles were, captioned "Meanwhile, at the drawing board", "Out of ink. Blot was the ink.", "Coffee works too." and "Nobody sleeps tonight!"
    And the dialog's footer says "Creating comic", shows the time from 0:00, the note "Stay on this page. Leaving cancels it." and "Cancel generation"
    And what I typed stays in view above it, and can't be changed until it ends

  @REQ-823-2
  Scenario: A screen reader skips the strip
    When I start making a comic from the article "https://example.com/article"
    Then a screen reader finds nothing in the strip

  @REQ-823-3
  Scenario: The panels appear one at a time, then start over
    Given my system asks for full motion
    When I start making a comic from the article "https://example.com/article"
    Then the first panel is there from the start, and the other three appear after it in turn, over and over

  @REQ-823-4
  Scenario: With reduced motion all four panels show and nothing moves
    Given my system asks for reduced motion
    When I start making a comic from the article "https://example.com/article"
    Then all four panels show from the start, and nothing in the strip moves

  @REQ-823-5
  Scenario: The strip goes away when the comic is ready
    When I start making a comic from the article "https://example.com/article"
    And the comic is ready
    Then the new comic opens, with no strip

  @REQ-823-6
  Scenario Outline: The styles come back when making the comic <ends>
    When I start making a comic from the article "https://example.com/article" and it <ends>
    Then the strip is gone and the comic styles are back, with "Anime" still chosen

    Examples:
      | ends         |
      | fails        |
      | is cancelled |

  @REQ-823-7
  Scenario: The captions are in Swedish too
    When I start making a comic from the article "https://example.com/article" with the app in Swedish
    Then the strip's captions are "Under tiden, vid ritbordet", "Slut på bläck. Blot var bläcket.", "Kaffe funkar också." and "Ingen sover i natt!"

  @REQ-823-8
  Scenario: The strip fits a narrow phone
    When I start making a comic from the article "https://example.com/article" on a 320 px wide phone
    Then the strip shows two panels per row, and the page doesn't scroll sideways
