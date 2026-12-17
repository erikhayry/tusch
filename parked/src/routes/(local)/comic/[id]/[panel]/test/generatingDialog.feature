Feature: The dialog while a panel image is made

  @REQ-301-1
  Scenario Outline: Making a panel image opens a dialog that says what is being made
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has a "<made as>" image and the comic is now "<now>"
    When I open panel 1 and press "<button>" while the AI is still working
    Then a "Generating image…" dialog names panel 1, its title and the "<variants>" being made
    And it has a timer counting up from 0:00, a "Generating image" progress bar, a note and a "Cancel generation" button, and no other loader shows

    Examples:
      | made as                | now                    | button                 | variants               |
      | Portrait and landscape | Portrait and landscape | Generate new image     | portrait and landscape |
      | Portrait only          | Portrait and landscape | Create landscape image | landscape              |
      | Landscape only         | Portrait and landscape | Create portrait image  | portrait               |
